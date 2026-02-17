/**
 * API service for communicating with the FastAPI backend
 */
import axios from 'axios';

const API_BASE = '/api';

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ============ STATUS ============

export async function getStatus() {
  const response = await api.get('/status');
  return response.data;
}

// ============ MASTER DATA ============

export async function loadAllMasterData() {
  const response = await api.get('/master-data');
  return response.data;
}

export async function getFabricQualities() {
  const response = await api.get('/fabrics');
  return response.data;
}

// ============ ARTICLES ============

export async function loadArticleBOM(sheetName) {
  const response = await api.get(`/articles/${encodeURIComponent(sheetName)}/bom`);
  return response.data;
}

export async function createNewArticleSheet(artNo) {
  const response = await api.post(`/articles?art_no=${encodeURIComponent(artNo)}`);
  return response.data;
}

// ============ BOM ============

export async function saveBOMFull(payload) {
  const response = await api.post('/bom', payload);
  return response.data;
}

export async function loadBOMByUID(uid) {
  const response = await api.get(`/bom/${encodeURIComponent(uid)}`);
  return response.data;
}

export async function loadBOMIndex(filter = {}) {
  const params = new URLSearchParams();
  if (filter.status) params.append('status', filter.status);
  if (filter.dplan_no) params.append('dplan_no', filter.dplan_no);
  const response = await api.get(`/bom?${params.toString()}`);
  return response.data;
}

export async function autoImportAllBOMs() {
  const response = await api.post('/bom/import');
  return response.data;
}

// ============ ALLOCATION ============

export async function allocateBOMs(uids, dplanNo) {
  const response = await api.post('/allocate', { uids, dplan_no: dplanNo });
  return response.data;
}

export async function unallocateBOMs(uids) {
  const response = await api.post('/unallocate', uids);
  return response.data;
}

// ============ PLANS ============

export async function loadDPlans() {
  const response = await api.get('/plans');
  return response.data;
}

export default api;
