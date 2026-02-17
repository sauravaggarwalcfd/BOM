import React, { useState, useEffect, useCallback } from 'react';
import * as api from './api';

// ============ MAIN APP ============
function App() {
  const [activeTab, setActiveTab] = useState('create');
  const [loading, setLoading] = useState(true);
  const [loadingMsg, setLoadingMsg] = useState('Loading Master Data...');
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem('bomSettings');
    return saved ? JSON.parse(saved) : { fontSize: 100, radius: 8, accent: '#5b8af5' };
  });

  // Demo Mode
  const [demoMode, setDemoMode] = useState(false);

  // Master Data
  const [master, setMaster] = useState({ articles: [], colors: [], components: [], units: [], master_articles: [], fabrics: [] });

  // Editor State
  const [editor, setEditor] = useState({
    mode: 'create',
    uid: null,
    curSheet: null,
    header: {},
    combos: []
  });

  // Pool State
  const [pool, setPool] = useState({ items: [], searchTerm: '' });

  // Allocator State
  const [allocator, setAllocator] = useState({ items: [], selected: [] });
  const [dplanInput, setDplanInput] = useState('');

  // Plans State
  const [plans, setPlans] = useState({ items: [], expanded: {}, planBOMs: {} });

  // Viewer State
  const [viewer, setViewer] = useState({ uid: null, data: null });

  // Modal State
  const [showNewArticleModal, setShowNewArticleModal] = useState(false);
  const [newArtNo, setNewArtNo] = useState('');

  // ============ EFFECTS ============
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty('--font-scale', settings.fontSize / 100);
    document.documentElement.style.setProperty('--radius', `${settings.radius}px`);
    document.documentElement.style.setProperty('--radius-lg', `${settings.radius + 4}px`);
    document.documentElement.style.setProperty('--accent', settings.accent);
    localStorage.setItem('bomSettings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    loadMasterData();
  }, []);

  // ============ TOAST ============
  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // ============ LOAD MASTER DATA ============
  const loadMasterData = async () => {
    try {
      setLoading(true);
      setLoadingMsg('Loading Master Data...');

      // Check status first
      try {
        const status = await api.getStatus();
        setDemoMode(status.demo_mode);
      } catch (e) {
        // Status check failed, continue anyway
      }

      const data = await api.loadAllMasterData();
      setMaster(data);
      showToast(`Loaded ${data.articles.length} articles, ${data.colors.length} colors, ${data.fabrics.length} fabrics`, 'success');
    } catch (err) {
      showToast('Failed to load master data: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ============ ARTICLE SELECTION ============
  const onArticleChange = async (sheetName) => {
    if (!sheetName) {
      setEditor({ mode: 'create', uid: null, curSheet: null, header: {}, combos: [] });
      return;
    }

    // Check if it's a new master article
    if (sheetName.startsWith('MASTER:')) {
      const artNo = sheetName.substring(7);
      try {
        setLoading(true);
        setLoadingMsg(`Creating sheet for "${artNo}"...`);
        const result = await api.createNewArticleSheet(artNo);
        if (result.error) {
          showToast(result.error, 'error');
          return;
        }
        showToast(`Sheet "${artNo}" created!`, 'success');
        sheetName = result.sheet_name;
        // Reload master data to get the new article
        await loadMasterData();
      } catch (err) {
        showToast('Create failed: ' + err.message, 'error');
        return;
      } finally {
        setLoading(false);
      }
    }

    try {
      setLoading(true);
      setLoadingMsg(`Loading ${sheetName}...`);
      const bom = await api.loadArticleBOM(sheetName);
      setEditor({
        mode: 'create',
        uid: null,
        curSheet: sheetName,
        header: bom.header,
        combos: bom.combos
      });
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ============ SAVE BOM ============
  const saveBOM = async () => {
    if (!editor.curSheet) {
      showToast('No article selected!', 'error');
      return;
    }

    const payload = {
      uid: editor.uid,
      header: {
        art_no: editor.header.art_no,
        set_no: editor.header.set_no,
        buyer: editor.header.buyer,
        season: editor.header.season,
        plan_date: editor.header.plan_date,
        plan_qty: calculateTotalQty(),
        remarks: editor.header.remarks
      },
      combos: editor.combos.map(c => ({
        combo_sr_no: c.combo_sr_no,
        combo_name: c.combo_name || c.color_name,
        lot_no: c.lot_no,
        lot_count: c.lot_count,
        color_id: c.color_id,
        color_code: c.color_code,
        color_name: c.color_name,
        plan_qty: c.plan_qty,
        bom_lines: c.bom_lines.map(l => ({
          fabric_quality: l.fabric_quality,
          plan_rat_gsm: l.plan_rat_gsm,
          priority: l.priority,
          component: l.component,
          avg: l.avg,
          unit: l.unit,
          extra_pcs: l.extra_pcs || 0,
          wastage_pcs: l.wastage_pcs || 0,
          shortage: l.shortage,
          greige_fabric_need: l.greige_fabric_need,
          fc_no: l.fc_no || ''
        }))
      }))
    };

    try {
      setLoading(true);
      setLoadingMsg('Saving BOM...');
      const result = await api.saveBOMFull(payload);
      showToast(result.message, 'success');
      // Reset editor
      setEditor({ mode: 'create', uid: null, curSheet: null, header: {}, combos: [] });
    } catch (err) {
      showToast('Save failed: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ============ COMBO OPERATIONS ============
  const addCombo = () => {
    const newCombo = {
      combo_sr_no: editor.combos.length + 1,
      combo_name: '',
      lot_no: '',
      lot_count: 1,
      color_id: '',
      color_code: '',
      color_name: '',
      plan_qty: 0,
      bom_lines: [{
        fabric_quality: '',
        plan_rat_gsm: '',
        priority: 1,
        component: '',
        avg: 0,
        unit: 'kg',
        extra_pcs: 0,
        wastage_pcs: 0,
        shortage: 0.1,
        ready_fabric_need: 0,
        greige_fabric_need: 0,
        fc_no: ''
      }]
    };
    setEditor(prev => ({ ...prev, combos: [...prev.combos, newCombo] }));
    showToast('New color added', 'success');
  };

  const copyLastCombo = () => {
    if (editor.combos.length === 0) {
      addCombo();
      return;
    }
    const lastCombo = editor.combos[editor.combos.length - 1];
    const newCombo = {
      ...JSON.parse(JSON.stringify(lastCombo)),
      combo_sr_no: editor.combos.length + 1,
      color_id: '',
      color_code: '',
      color_name: '',
      combo_name: ''
    };
    setEditor(prev => ({ ...prev, combos: [...prev.combos, newCombo] }));
    showToast('Last color copied! Change color & tweak values.', 'success');
  };

  const removeCombo = (idx) => {
    if (editor.combos.length <= 1) {
      showToast('Need at least one color', 'error');
      return;
    }
    if (window.confirm(`Remove this color and all its BOM lines?`)) {
      const newCombos = editor.combos.filter((_, i) => i !== idx).map((c, i) => ({ ...c, combo_sr_no: i + 1 }));
      setEditor(prev => ({ ...prev, combos: newCombos }));
      showToast('Color removed', 'success');
    }
  };

  const updateCombo = (idx, field, value) => {
    setEditor(prev => {
      const newCombos = [...prev.combos];
      newCombos[idx] = { ...newCombos[idx], [field]: value };
      return { ...prev, combos: newCombos };
    });
  };

  // ============ BOM LINE OPERATIONS ============
  const addBOMLine = (comboIdx) => {
    setEditor(prev => {
      const newCombos = [...prev.combos];
      newCombos[comboIdx].bom_lines.push({
        fabric_quality: '',
        plan_rat_gsm: '',
        priority: newCombos[comboIdx].bom_lines.length + 1,
        component: '',
        avg: 0,
        unit: 'kg',
        extra_pcs: 0,
        wastage_pcs: 0,
        shortage: 0.1,
        ready_fabric_need: 0,
        greige_fabric_need: 0,
        fc_no: ''
      });
      return { ...prev, combos: newCombos };
    });
  };

  const removeBOMLine = (comboIdx, lineIdx) => {
    setEditor(prev => {
      const newCombos = [...prev.combos];
      if (newCombos[comboIdx].bom_lines.length <= 1) {
        showToast('Need at least one BOM line', 'error');
        return prev;
      }
      newCombos[comboIdx].bom_lines = newCombos[comboIdx].bom_lines.filter((_, i) => i !== lineIdx);
      return { ...prev, combos: newCombos };
    });
  };

  const updateBOMLine = (comboIdx, lineIdx, field, value) => {
    setEditor(prev => {
      const newCombos = [...prev.combos];
      newCombos[comboIdx].bom_lines[lineIdx] = {
        ...newCombos[comboIdx].bom_lines[lineIdx],
        [field]: value
      };
      return { ...prev, combos: newCombos };
    });
  };

  // ============ CALCULATIONS ============
  const calculateTotalQty = () => {
    return editor.combos.reduce((sum, c) => sum + (parseFloat(c.plan_qty) || 0), 0);
  };

  const calculateReadyNeed = (combo, line) => {
    const pq = parseFloat(combo.plan_qty) || 0;
    const avg = parseFloat(line.avg) || 0;
    const extra = parseFloat(line.extra_pcs) || 0;
    const waste = parseFloat(line.wastage_pcs) || 0;
    return (pq + pq * extra + pq * waste) * avg;
  };

  const calculateGreigeNeed = (combo, line) => {
    if (line.unit === 'Pcs') return parseFloat(line.greige_fabric_need) || 0;
    const readyNeed = calculateReadyNeed(combo, line);
    const shortage = parseFloat(line.shortage) || 0;
    return readyNeed * (1 + shortage);
  };

  // ============ POOL TAB ============
  const loadPool = async () => {
    try {
      setLoading(true);
      setLoadingMsg('Syncing BOMs...');
      const result = await api.autoImportAllBOMs();
      setPool({ items: result.items, searchTerm: '' });
      if (result.imported > 0) {
        showToast(`${result.imported} new BOM(s) auto-imported`, 'success');
      }
    } catch (err) {
      showToast('Pool load error: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const filteredPoolItems = pool.items.filter(item => {
    if (!pool.searchTerm) return true;
    const q = pool.searchTerm.toLowerCase();
    return `${item.art_no} ${item.buyer} ${item.season || ''} ${item.set_no || ''} ${item.uid}`.toLowerCase().includes(q);
  });

  // ============ ALLOCATOR TAB ============
  const loadAllocateList = async () => {
    try {
      setLoading(true);
      setLoadingMsg('Syncing BOMs...');
      const result = await api.autoImportAllBOMs();
      setAllocator({ items: result.items, selected: [] });
    } catch (err) {
      showToast('Load error: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const toggleAllocateRow = (uid) => {
    setAllocator(prev => {
      const idx = prev.selected.indexOf(uid);
      if (idx === -1) {
        return { ...prev, selected: [...prev.selected, uid] };
      } else {
        return { ...prev, selected: prev.selected.filter(u => u !== uid) };
      }
    });
  };

  const doAllocate = async () => {
    if (!dplanInput.trim()) {
      showToast('Enter D.Plan number', 'error');
      return;
    }
    if (allocator.selected.length === 0) {
      showToast('Select BOMs first', 'error');
      return;
    }

    try {
      setLoading(true);
      setLoadingMsg(`Allocating ${allocator.selected.length} BOMs to ${dplanInput}...`);
      const result = await api.allocateBOMs(allocator.selected, dplanInput);
      showToast(result.message, 'success');
      loadAllocateList();
    } catch (err) {
      showToast('Allocate failed: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ============ PLANS TAB ============
  const loadPlans = async () => {
    try {
      const plansList = await api.loadDPlans();
      setPlans(prev => ({ ...prev, items: plansList }));
    } catch (err) {
      showToast('Plans load error: ' + err.message, 'error');
    }
  };

  const togglePlan = async (dplanNo) => {
    setPlans(prev => {
      const expanded = { ...prev.expanded, [dplanNo]: !prev.expanded[dplanNo] };
      return { ...prev, expanded };
    });

    if (!plans.expanded[dplanNo] && !plans.planBOMs[dplanNo]) {
      try {
        const items = await api.loadBOMIndex({ dplan_no: dplanNo });
        setPlans(prev => ({
          ...prev,
          planBOMs: { ...prev.planBOMs, [dplanNo]: items }
        }));
      } catch (err) {
        showToast('Error: ' + err.message, 'error');
      }
    }
  };

  const unallocateSingle = async (uid, dplanNo) => {
    if (!window.confirm(`Unallocate this BOM from ${dplanNo}?`)) return;

    try {
      setLoading(true);
      await api.unallocateBOMs([uid]);
      showToast('BOM unallocated', 'success');
      setPlans(prev => {
        const planBOMs = { ...prev.planBOMs };
        delete planBOMs[dplanNo];
        return { ...prev, planBOMs };
      });
      loadPlans();
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ============ VIEW TAB ============
  const viewBOM = async (uid) => {
    try {
      setLoading(true);
      setLoadingMsg('Loading BOM...');
      const bom = await api.loadBOMByUID(uid);
      setViewer({ uid, data: bom });
      setActiveTab('view');
    } catch (err) {
      showToast('View error: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const editBOM = async (uid) => {
    try {
      setLoading(true);
      setLoadingMsg('Loading BOM for editing...');
      const bom = await api.loadBOMByUID(uid);
      setEditor({
        mode: 'edit',
        uid,
        curSheet: bom.header.art_no || bom.header.sheet_name,
        header: bom.header,
        combos: bom.combos
      });
      setActiveTab('create');
      showToast(`Editing BOM ${uid}`, 'success');
    } catch (err) {
      showToast('Edit error: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ============ NEW ARTICLE MODAL ============
  const createNewArticle = async () => {
    if (!newArtNo.trim()) {
      showToast('Enter article number', 'error');
      return;
    }
    try {
      setShowNewArticleModal(false);
      setLoading(true);
      setLoadingMsg(`Creating "${newArtNo}"...`);
      const result = await api.createNewArticleSheet(newArtNo.trim());
      if (result.error) {
        showToast(result.error, 'error');
        return;
      }
      showToast(`Article "${newArtNo}" created!`, 'success');
      await loadMasterData();
      await onArticleChange(result.sheet_name);
    } catch (err) {
      showToast('Failed: ' + err.message, 'error');
    } finally {
      setLoading(false);
      setNewArtNo('');
    }
  };

  // ============ TAB CHANGE ============
  useEffect(() => {
    if (activeTab === 'pool') loadPool();
    if (activeTab === 'allocate') loadAllocateList();
    if (activeTab === 'plans') loadPlans();
  }, [activeTab]);

  // ============ ARTICLE OPTIONS ============
  const getArticleOptions = () => {
    const sheetMap = {};
    master.articles.forEach(a => {
      sheetMap[a.art_no.trim()] = a;
    });

    const options = [];
    const addedArts = new Set();

    // Master articles first
    master.master_articles.forEach(ma => {
      const artNo = ma.art_no;
      const existing = sheetMap[artNo];
      options.push({
        value: existing ? existing.sheet_name : `MASTER:${artNo}`,
        label: existing
          ? `${artNo}${existing.season ? ` (${existing.season})` : ''} \u2714`
          : `${artNo} [New]`
      });
      addedArts.add(artNo);
    });

    // Legacy articles not in master
    master.articles.forEach(a => {
      if (!addedArts.has(a.art_no.trim())) {
        options.push({
          value: a.sheet_name,
          label: `${a.art_no}${a.season ? ` (${a.season})` : ''} \u2714`
        });
      }
    });

    return options;
  };

  // ============ RENDER ============
  return (
    <div className="app">
      {/* Loading Overlay */}
      {loading && (
        <div className="loading-overlay">
          <div className="spinner"></div>
          <div className="loading-text">{loadingMsg}</div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.type}`}>
            {toast.type === 'success' ? '\u2713' : '\u2717'} {toast.message}
          </div>
        </div>
      )}

      {/* Demo Mode Banner */}
      {demoMode && (
        <div className="demo-banner">
          <span>DEMO MODE</span> - Running with sample data. Set up Google Sheets credentials to connect to your spreadsheet.
        </div>
      )}

      {/* Header */}
      <header className="app-header">
        <div className="brand">
          <div className="logo">C</div>
          <div>
            <h1>Dyeing BOM Manager</h1>
            <span>Confidence Clothing &middot; Fabric Planning</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {activeTab === 'create' && (
            <button
              className="btn btn-success btn-lg"
              onClick={saveBOM}
              disabled={!editor.curSheet}
            >
              Save BOM
            </button>
          )}
        </div>
      </header>

      {/* Tab Bar */}
      <nav className="tab-bar">
        {['create', 'view', 'pool', 'allocate', 'plans', 'settings'].map(tab => (
          <button
            key={tab}
            className={`tab-btn ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
            style={tab === 'settings' ? { marginLeft: 'auto' } : {}}
          >
            <span className="tab-icon">
              {tab === 'create' && '\u270E'}
              {tab === 'view' && '\uD83D\uDCC4'}
              {tab === 'pool' && '\uD83D\uDCE6'}
              {tab === 'allocate' && '\uD83D\uDD17'}
              {tab === 'plans' && '\uD83D\uDCCB'}
              {tab === 'settings' && '\u2699'}
            </span>
            {' '}{tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </nav>

      {/* Tab Panels */}
      <main>
        {/* CREATE TAB */}
        {activeTab === 'create' && (
          <div className="main-container">
            <div className="card">
              <div className="card-title">Select or Create Article</div>
              <div className="article-selector">
                <div className="form-group" style={{ minWidth: '260px' }}>
                  <label>Article</label>
                  <select
                    value={editor.curSheet || ''}
                    onChange={(e) => onArticleChange(e.target.value)}
                  >
                    <option value="">-- Select Article --</option>
                    {getArticleOptions().map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Set No.</label>
                  <input type="text" value={editor.header.set_no || ''} readOnly />
                </div>
                <div className="form-group">
                  <label>Season</label>
                  <input type="text" value={editor.header.season || ''} readOnly />
                </div>
                <div className="form-group">
                  <label>Buyer</label>
                  <input type="text" value={editor.header.buyer || ''} readOnly />
                </div>
                <div className="form-group">
                  <label>Total Plan Qty</label>
                  <input type="text" value={calculateTotalQty()} readOnly className="computed" />
                </div>
                <div className="form-group">
                  <label>Plan Date</label>
                  <input
                    type="date"
                    value={editor.header.plan_date?.split('T')[0] || ''}
                    onChange={(e) => setEditor(prev => ({
                      ...prev,
                      header: { ...prev.header, plan_date: e.target.value }
                    }))}
                  />
                </div>
                <div className="form-group" style={{ minWidth: '250px' }}>
                  <label>Remarks</label>
                  <input
                    type="text"
                    value={editor.header.remarks || ''}
                    onChange={(e) => setEditor(prev => ({
                      ...prev,
                      header: { ...prev.header, remarks: e.target.value }
                    }))}
                    placeholder="Optional remarks..."
                  />
                </div>
                <button className="btn btn-primary" onClick={() => setShowNewArticleModal(true)}>
                  + New Article
                </button>
              </div>
            </div>

            {editor.curSheet ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '15px', fontWeight: 600 }}>Color Combos</span>
                    <span className="badge">{editor.combos.length} Colors</span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="btn" onClick={addCombo}>+ Add Color</button>
                    <button className="btn btn-primary" onClick={copyLastCombo}>Copy Last Color</button>
                  </div>
                </div>

                {editor.combos.map((combo, comboIdx) => (
                  <div key={comboIdx} className="combo-block">
                    <div className="combo-header">
                      <div className="combo-tag">
                        <span className="num">C{comboIdx + 1}</span>
                        <span>{combo.color_name || 'New Color'}</span>
                      </div>
                      <div className="combo-actions">
                        <button className="btn btn-sm" onClick={() => {
                          const cp = JSON.parse(JSON.stringify(combo));
                          cp.combo_sr_no = editor.combos.length + 1;
                          cp.color_id = ''; cp.color_code = ''; cp.color_name = ''; cp.combo_name = '';
                          setEditor(prev => ({ ...prev, combos: [...prev.combos, cp] }));
                          showToast(`Color ${comboIdx + 1} duplicated`, 'success');
                        }}>Copy</button>
                        <button className="btn btn-sm btn-danger" onClick={() => removeCombo(comboIdx)}>
                          \u2715
                        </button>
                      </div>
                    </div>
                    <div className="combo-body">
                      <div className="combo-meta">
                        <div className="form-group">
                          <label>Combo Sr No.</label>
                          <input
                            type="text"
                            value={combo.combo_sr_no || ''}
                            onChange={(e) => updateCombo(comboIdx, 'combo_sr_no', e.target.value)}
                          />
                        </div>
                        <div className="form-group">
                          <label>Color (from Master)</label>
                          <select
                            value={`${combo.color_id}|${combo.color_code}|${combo.color_name}`}
                            onChange={(e) => {
                              const parts = e.target.value.split('|');
                              if (parts.length === 3) {
                                updateCombo(comboIdx, 'color_id', parts[0]);
                                updateCombo(comboIdx, 'color_code', parts[1]);
                                updateCombo(comboIdx, 'color_name', parts[2]);
                                updateCombo(comboIdx, 'combo_name', parts[2]);
                              }
                            }}
                          >
                            <option value="">-- Select --</option>
                            {master.colors.map((c, i) => (
                              <option key={i} value={`${c.id}|${c.code}|${c.name}`}>
                                {c.id}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="form-group">
                          <label>Color Code</label>
                          <input
                            type="text"
                            value={combo.color_code || ''}
                            onChange={(e) => updateCombo(comboIdx, 'color_code', e.target.value)}
                          />
                        </div>
                        <div className="form-group">
                          <label>Color Name</label>
                          <input
                            type="text"
                            value={combo.color_name || ''}
                            onChange={(e) => {
                              updateCombo(comboIdx, 'color_name', e.target.value);
                              updateCombo(comboIdx, 'combo_name', e.target.value);
                            }}
                          />
                        </div>
                        <div className="form-group">
                          <label>Lot No.</label>
                          <input
                            type="number"
                            value={combo.lot_no || ''}
                            onChange={(e) => updateCombo(comboIdx, 'lot_no', e.target.value)}
                          />
                        </div>
                        <div className="form-group">
                          <label>Lot Count</label>
                          <input
                            type="number"
                            value={combo.lot_count || 1}
                            onChange={(e) => updateCombo(comboIdx, 'lot_count', parseInt(e.target.value) || 1)}
                          />
                        </div>
                        <div className="form-group">
                          <label>Plan Qty (Pcs)</label>
                          <input
                            type="number"
                            value={combo.plan_qty || ''}
                            onChange={(e) => updateCombo(comboIdx, 'plan_qty', parseFloat(e.target.value) || 0)}
                          />
                        </div>
                      </div>

                      <div className="bom-table-wrap">
                        <table className="bom-table">
                          <thead>
                            <tr>
                              <th className="col-fabric">Fabric Quality</th>
                              <th>GSM/Width</th>
                              <th>Prio</th>
                              <th className="col-component">Component</th>
                              <th className="col-num">AVG</th>
                              <th className="col-unit">Unit</th>
                              <th className="col-num">Extra%</th>
                              <th className="col-num">Wastage%</th>
                              <th className="col-num">Shortage%</th>
                              <th className="col-num">Ready Need</th>
                              <th className="col-num">Greige Need</th>
                              <th className="col-act"></th>
                            </tr>
                          </thead>
                          <tbody>
                            {combo.bom_lines.map((line, lineIdx) => (
                              <tr key={lineIdx}>
                                <td className="col-fabric">
                                  <input
                                    value={line.fabric_quality || ''}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'fabric_quality', e.target.value)}
                                    list="fabricList"
                                    placeholder="Type fabric..."
                                  />
                                </td>
                                <td>
                                  <input
                                    value={line.plan_rat_gsm || ''}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'plan_rat_gsm', e.target.value)}
                                    style={{ width: '90px' }}
                                    placeholder='180/68"'
                                  />
                                </td>
                                <td>
                                  <input
                                    type="number"
                                    value={line.priority || ''}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'priority', e.target.value)}
                                    style={{ width: '50px' }}
                                  />
                                </td>
                                <td className="col-component">
                                  <input
                                    value={line.component || ''}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'component', e.target.value)}
                                    list="componentList"
                                    placeholder="Component..."
                                  />
                                </td>
                                <td className="col-num">
                                  <input
                                    type="number"
                                    step="0.001"
                                    value={line.avg || ''}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'avg', parseFloat(e.target.value) || 0)}
                                    style={{ width: '75px' }}
                                  />
                                </td>
                                <td className="col-unit">
                                  <select
                                    value={line.unit || 'kg'}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'unit', e.target.value)}
                                  >
                                    {['kg', 'Pcs', 'Meter', 'Cuts'].map(u => (
                                      <option key={u} value={u}>{u}</option>
                                    ))}
                                  </select>
                                </td>
                                <td className="col-num">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={line.extra_pcs || ''}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'extra_pcs', parseFloat(e.target.value) || 0)}
                                    style={{ width: '65px' }}
                                  />
                                </td>
                                <td className="col-num">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={line.wastage_pcs || ''}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'wastage_pcs', parseFloat(e.target.value) || 0)}
                                    style={{ width: '65px' }}
                                  />
                                </td>
                                <td className="col-num">
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={line.shortage || ''}
                                    onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'shortage', parseFloat(e.target.value) || 0)}
                                    style={{ width: '65px' }}
                                  />
                                </td>
                                <td>
                                  <div className="computed-cell">
                                    {calculateReadyNeed(combo, line).toFixed(2)}
                                  </div>
                                </td>
                                <td>
                                  {line.unit === 'Pcs' ? (
                                    <input
                                      type="number"
                                      className="pcs-greige"
                                      value={line.greige_fabric_need || ''}
                                      onChange={(e) => updateBOMLine(comboIdx, lineIdx, 'greige_fabric_need', parseFloat(e.target.value) || 0)}
                                    />
                                  ) : (
                                    <div className="computed-cell">
                                      {calculateGreigeNeed(combo, line).toFixed(2)}
                                    </div>
                                  )}
                                </td>
                                <td className="col-act">
                                  <button
                                    className="btn btn-sm btn-danger"
                                    onClick={() => removeBOMLine(comboIdx, lineIdx)}
                                    style={{ padding: '2px 6px' }}
                                  >
                                    \u2715
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="bom-row-actions">
                        <button className="btn btn-sm" onClick={() => addBOMLine(comboIdx)}>
                          + Add BOM Line
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <div className="empty-state">
                <div className="icon">\uD83D\uDCCB</div>
                <h3>Select an Article to Begin</h3>
                <p>Choose an existing article from the dropdown, or create a new one to start entering fabric BOM data.</p>
              </div>
            )}

            {/* Datalists */}
            <datalist id="fabricList">
              {master.fabrics.map((f, i) => (
                <option key={i} value={f.quality} />
              ))}
            </datalist>
            <datalist id="componentList">
              {master.components.map((c, i) => (
                <option key={i} value={c} />
              ))}
            </datalist>
          </div>
        )}

        {/* VIEW TAB */}
        {activeTab === 'view' && (
          <div className="main-container">
            {viewer.data ? (
              <div>
                <div className="view-header">
                  <h2>BOM: {viewer.data.header.art_no} <span style={{ color: 'var(--text-dim)', fontWeight: 400, fontSize: '14px' }}>{viewer.data.header.uid}</span></h2>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="btn btn-primary" onClick={() => editBOM(viewer.uid)}>Edit</button>
                    <button className="btn" onClick={() => window.print()}>Print</button>
                  </div>
                </div>
                <div className="view-meta">
                  <div className="view-meta-item"><label>Article</label><div className="val">{viewer.data.header.art_no}</div></div>
                  <div className="view-meta-item"><label>Set No.</label><div className="val">{viewer.data.header.set_no}</div></div>
                  <div className="view-meta-item"><label>Season</label><div className="val">{viewer.data.header.season}</div></div>
                  <div className="view-meta-item"><label>Buyer</label><div className="val">{viewer.data.header.buyer}</div></div>
                  <div className="view-meta-item"><label>Plan Qty</label><div className="val">{viewer.data.header.plan_qty}</div></div>
                  <div className="view-meta-item"><label>Status</label><div className="val">{viewer.data.header.status}</div></div>
                  <div className="view-meta-item"><label>D.Plan</label><div className="val">{viewer.data.header.dplan_no || '\u2014'}</div></div>
                </div>

                {viewer.data.combos.map((c, ci) => (
                  <div key={ci} className="view-combo">
                    <div className="view-combo-hdr">
                      <div className="name">
                        <span className="num">C{ci + 1}</span>
                        {c.color_name} <span style={{ color: 'var(--text-dim)', fontSize: '12px' }}>{c.color_id}</span>
                      </div>
                      <div className="qty">Qty: {Number(c.plan_qty).toLocaleString()}</div>
                    </div>
                    <table className="view-table">
                      <thead>
                        <tr>
                          <th>Fabric Quality</th>
                          <th>GSM</th>
                          <th>Component</th>
                          <th>AVG</th>
                          <th>Unit</th>
                          <th>Extra%</th>
                          <th>Waste%</th>
                          <th>Short%</th>
                          <th>Ready Need</th>
                          <th>Greige Need</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.bom_lines.map((l, li) => (
                          <tr key={li}>
                            <td>{l.fabric_quality}</td>
                            <td>{l.plan_rat_gsm}</td>
                            <td>{l.component}</td>
                            <td className="num">{l.avg}</td>
                            <td>{l.unit}</td>
                            <td className="num">{l.extra_pcs ? Number(l.extra_pcs).toFixed(2) : ''}</td>
                            <td className="num">{l.wastage_pcs ? Number(l.wastage_pcs).toFixed(2) : ''}</td>
                            <td className="num">{l.shortage ? Number(l.shortage).toFixed(2) : ''}</td>
                            <td className="num">{l.ready_fabric_need ? Number(l.ready_fabric_need).toFixed(2) : ''}</td>
                            <td className="num">{l.greige_fabric_need ? Number(l.greige_fabric_need).toFixed(2) : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <div className="icon">\uD83D\uDCC4</div>
                <h3>No BOM Selected</h3>
                <p>Save a BOM from the Create tab, or click "View" on any BOM in the Pool/Plans tabs.</p>
              </div>
            )}
          </div>
        )}

        {/* POOL TAB */}
        {activeTab === 'pool' && (
          <div className="main-container">
            <div className="card">
              <div className="toolbar">
                <div className="card-title" style={{ marginBottom: 0 }}>Unallocated BOMs</div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="text"
                    className="search-box"
                    placeholder="Search by article, buyer, season..."
                    value={pool.searchTerm}
                    onChange={(e) => setPool(prev => ({ ...prev, searchTerm: e.target.value }))}
                  />
                  <button className="btn btn-primary" onClick={loadPool}>Refresh</button>
                </div>
              </div>

              {filteredPoolItems.length > 0 ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>BOM ID</th>
                      <th>Article</th>
                      <th>Set No</th>
                      <th>Season</th>
                      <th>Buyer</th>
                      <th>Combos</th>
                      <th>Plan Qty</th>
                      <th>Created</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPoolItems.map(item => (
                      <tr key={item.uid}>
                        <td>{item.uid}</td>
                        <td>{item.art_no}</td>
                        <td>{item.set_no}</td>
                        <td>{item.season}</td>
                        <td>{item.buyer}</td>
                        <td>{item.combo_count}</td>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace' }}>{Number(item.plan_qty).toLocaleString()}</td>
                        <td>{item.created_at ? new Date(item.created_at).toLocaleDateString() : ''}</td>
                        <td>
                          <button className="btn btn-sm" onClick={() => viewBOM(item.uid)}>View</button>
                          <button className="btn btn-sm" onClick={() => editBOM(item.uid)} style={{ marginLeft: '4px' }}>Edit</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty-state"><p>No unallocated BOMs found</p></div>
              )}
            </div>
          </div>
        )}

        {/* ALLOCATE TAB */}
        {activeTab === 'allocate' && (
          <div className="main-container">
            <div className="card">
              <div className="toolbar">
                <div className="card-title" style={{ marginBottom: 0 }}>Select BOMs to Allocate</div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                    <label style={{ whiteSpace: 'nowrap' }}>D.Plan No:</label>
                    <input
                      type="text"
                      value={dplanInput}
                      onChange={(e) => setDplanInput(e.target.value)}
                      placeholder="e.g. 2609 DP"
                      style={{ width: '160px' }}
                    />
                  </div>
                  <button
                    className="btn btn-success"
                    onClick={doAllocate}
                    disabled={allocator.selected.length === 0 || !dplanInput.trim()}
                  >
                    Allocate{allocator.selected.length > 0 ? ` (${allocator.selected.length})` : ''}
                  </button>
                  <button className="btn" onClick={loadAllocateList}>Refresh</button>
                </div>
              </div>

              {allocator.items.length > 0 ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}>
                        <input
                          type="checkbox"
                          checked={allocator.selected.length === allocator.items.length && allocator.items.length > 0}
                          onChange={(e) => {
                            setAllocator(prev => ({
                              ...prev,
                              selected: e.target.checked ? prev.items.map(i => i.uid) : []
                            }));
                          }}
                        />
                      </th>
                      <th>BOM ID</th>
                      <th>Article</th>
                      <th>Buyer</th>
                      <th>Combos</th>
                      <th>Plan Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocator.items.map(item => (
                      <tr key={item.uid} className={allocator.selected.includes(item.uid) ? 'selected' : ''}>
                        <td>
                          <input
                            type="checkbox"
                            checked={allocator.selected.includes(item.uid)}
                            onChange={() => toggleAllocateRow(item.uid)}
                          />
                        </td>
                        <td>{item.uid}</td>
                        <td>{item.art_no}</td>
                        <td>{item.buyer}</td>
                        <td>{item.combo_count}</td>
                        <td style={{ fontFamily: 'JetBrains Mono, monospace' }}>{Number(item.plan_qty).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty-state"><p>No unallocated BOMs to allocate</p></div>
              )}
            </div>
          </div>
        )}

        {/* PLANS TAB */}
        {activeTab === 'plans' && (
          <div className="main-container">
            <div className="card">
              <div className="toolbar">
                <div className="card-title" style={{ marginBottom: 0 }}>Dyeing Plans</div>
                <button className="btn btn-primary" onClick={loadPlans}>Refresh</button>
              </div>

              {plans.items.length > 0 ? (
                plans.items.map(plan => (
                  <div key={plan.dplan_no} className="plan-section">
                    <div
                      className={`plan-header ${plans.expanded[plan.dplan_no] ? 'open' : ''}`}
                      onClick={() => togglePlan(plan.dplan_no)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span className="arrow">{plans.expanded[plan.dplan_no] ? '\u25BC' : '\u25B6'}</span>
                        <strong>{plan.dplan_no}</strong>
                        <span className="badge">{plan.bom_count} BOMs</span>
                        <span style={{ fontFamily: 'JetBrains Mono, monospace', color: 'var(--success)', fontSize: '13px' }}>
                          Qty: {Number(plan.total_qty).toLocaleString()}
                        </span>
                      </div>
                      <span style={{ color: 'var(--text-dim)', fontSize: '12px' }}>{plan.created_by}</span>
                    </div>
                    {plans.expanded[plan.dplan_no] && (
                      <div className="plan-body open">
                        {plans.planBOMs[plan.dplan_no] ? (
                          plans.planBOMs[plan.dplan_no].length > 0 ? (
                            <table className="data-table">
                              <thead>
                                <tr>
                                  <th>BOM ID</th>
                                  <th>Article</th>
                                  <th>Set No</th>
                                  <th>Buyer</th>
                                  <th>Combos</th>
                                  <th>Plan Qty</th>
                                  <th>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {plans.planBOMs[plan.dplan_no].map(item => (
                                  <tr key={item.uid}>
                                    <td>{item.uid}</td>
                                    <td>{item.art_no}</td>
                                    <td>{item.set_no}</td>
                                    <td>{item.buyer}</td>
                                    <td>{item.combo_count}</td>
                                    <td style={{ fontFamily: 'JetBrains Mono, monospace' }}>{Number(item.plan_qty).toLocaleString()}</td>
                                    <td>
                                      <button className="btn btn-sm" onClick={() => viewBOM(item.uid)}>View</button>
                                      <button
                                        className="btn btn-sm btn-danger"
                                        onClick={() => unallocateSingle(item.uid, plan.dplan_no)}
                                        style={{ marginLeft: '4px' }}
                                      >
                                        Unallocate
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : (
                            <div style={{ padding: '20px', color: 'var(--text-dim)' }}>No BOMs in this plan</div>
                          )
                        ) : (
                          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-dim)' }}>Loading...</div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="empty-state"><p>No dyeing plans found</p></div>
              )}
            </div>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <div className="main-container">
            <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '22px', fontWeight: 700 }}>Settings</h2>
                <p style={{ color: 'var(--text-dim)', fontSize: '13px', marginTop: '4px' }}>Customize appearance and visual preferences</p>
              </div>
              <span
                className="reset-link"
                onClick={() => {
                  setTheme('dark');
                  setSettings({ fontSize: 100, radius: 8, accent: '#5b8af5' });
                }}
              >
                Reset to Defaults
              </span>
            </div>
            <div className="settings-grid">
              <div className="settings-section">
                <h3>Theme Mode</h3>
                <div className="theme-grid">
                  {[
                    { id: 'dark', name: 'Dark', desc: 'Default dark theme', colors: ['#0f1117', '#1a1d27', '#5b8af5', '#3dd68c'] },
                    { id: 'light', name: 'Light', desc: 'Clean light theme', colors: ['#f4f5f7', '#ffffff', '#4a7ae8', '#1a9f5c'] },
                    { id: 'midnight', name: 'Midnight Blue', desc: 'Deep blue tones', colors: ['#0b0e1a', '#111630', '#6b8cff', '#34d89a'] },
                    { id: 'forest', name: 'Forest', desc: 'Earthy greens', colors: ['#0c1410', '#142018', '#4caf6a', '#5ee09a'] }
                  ].map(t => (
                    <div
                      key={t.id}
                      className={`theme-card ${theme === t.id ? 'active' : ''}`}
                      onClick={() => setTheme(t.id)}
                    >
                      <div className="preview">
                        {t.colors.map((c, i) => (
                          <span key={i} style={{ background: c }}></span>
                        ))}
                      </div>
                      <div className="name">{t.name}</div>
                      <div className="desc">{t.desc}</div>
                      <div className="check">\u2713</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="settings-section">
                <h3>Visual Settings</h3>
                <div className="setting-row">
                  <div>
                    <label>Font Size</label>
                    <div className="sub">Scale all text across the app</div>
                  </div>
                  <div className="range-wrap">
                    <span className="range-val">{settings.fontSize}%</span>
                    <input
                      type="range"
                      min="80"
                      max="160"
                      step="5"
                      value={settings.fontSize}
                      onChange={(e) => setSettings(prev => ({ ...prev, fontSize: parseInt(e.target.value) }))}
                    />
                  </div>
                </div>
                <div className="setting-row">
                  <div>
                    <label>Border Radius</label>
                    <div className="sub">Roundness of cards, buttons, inputs</div>
                  </div>
                  <div className="range-wrap">
                    <span className="range-val">{settings.radius}px</span>
                    <input
                      type="range"
                      min="0"
                      max="16"
                      step="2"
                      value={settings.radius}
                      onChange={(e) => setSettings(prev => ({ ...prev, radius: parseInt(e.target.value) }))}
                    />
                  </div>
                </div>
                <div className="setting-row">
                  <div>
                    <label>Accent Color</label>
                    <div className="sub">Primary highlight color</div>
                  </div>
                  <div className="color-swatches">
                    {['#5b8af5', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#ef4444', '#06b6d4', '#f97316'].map(c => (
                      <div
                        key={c}
                        className={`color-swatch ${settings.accent === c ? 'active' : ''}`}
                        style={{ background: c }}
                        onClick={() => setSettings(prev => ({ ...prev, accent: c }))}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* New Article Modal */}
      {showNewArticleModal && (
        <div className="modal-bg show" onClick={() => setShowNewArticleModal(false)}>
          <div className="card" style={{ width: '420px' }} onClick={e => e.stopPropagation()}>
            <div className="card-title">Create New Article Sheet</div>
            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label>Article Number (becomes sheet tab name)</label>
              <input
                type="text"
                value={newArtNo}
                onChange={(e) => setNewArtNo(e.target.value)}
                placeholder="e.g. 4567 HP"
                autoFocus
              />
            </div>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setShowNewArticleModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={createNewArticle}>Create Sheet</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
