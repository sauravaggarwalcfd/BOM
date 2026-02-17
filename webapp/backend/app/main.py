"""FastAPI main application."""
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional, List

from .config import get_settings
from .models import (
    MasterData, BOM, BOMSaveRequest, BOMIndexItem, BOMIndexFilter,
    DyeingPlan, AllocateRequest, AllocateResponse, SaveBOMResponse,
    ImportResponse, SuccessResponse, FabricQuality
)
from .sheets_service import get_sheets_service, SheetsService

app = FastAPI(
    title="Dyeing BOM Manager API",
    description="API for managing Dyeing Bill of Materials",
    version="1.0.0"
)

# Configure CORS
settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_service() -> SheetsService:
    """Dependency to get sheets service."""
    return get_sheets_service()


# ============ HEALTH CHECK ============

@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "ok", "message": "Dyeing BOM Manager API is running"}


@app.get("/api/status")
async def get_status(service: SheetsService = Depends(get_service)):
    """Get application status including demo mode info."""
    return {
        "status": "ok",
        "demo_mode": service.demo_mode,
        "message": service.error_message if service.demo_mode else "Connected to Google Sheets",
        "spreadsheet_configured": not service.demo_mode
    }


# ============ MASTER DATA ENDPOINTS ============

@app.get("/api/master-data", response_model=MasterData)
async def get_master_data(service: SheetsService = Depends(get_service)):
    """Load all master data (articles, colors, components, fabrics)."""
    try:
        return service.load_all_master_data()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/fabrics", response_model=List[FabricQuality])
async def get_fabrics(service: SheetsService = Depends(get_service)):
    """Get all fabric qualities."""
    try:
        return service.get_fabric_qualities()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============ ARTICLE ENDPOINTS ============

@app.get("/api/articles/{sheet_name}/bom", response_model=BOM)
async def get_article_bom(sheet_name: str, service: SheetsService = Depends(get_service)):
    """Load BOM data from an article sheet."""
    try:
        return service.load_article_bom(sheet_name)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/api/articles", response_model=dict)
async def create_article(art_no: str, service: SheetsService = Depends(get_service)):
    """Create a new article sheet from DUMMY template."""
    try:
        result = service.create_new_article_sheet(art_no)
        if "error" in result:
            raise HTTPException(status_code=400, detail=result["error"])
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============ BOM ENDPOINTS ============

@app.post("/api/bom", response_model=SaveBOMResponse)
async def save_bom(request: BOMSaveRequest, service: SheetsService = Depends(get_service)):
    """Save a BOM (create or update)."""
    try:
        result = service.save_bom_full(request.uid, request.header, request.combos)
        return SaveBOMResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/bom/{uid}", response_model=BOM)
async def get_bom(uid: str, service: SheetsService = Depends(get_service)):
    """Load a BOM by UID."""
    try:
        return service.load_bom_by_uid(uid)
    except Exception as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/bom", response_model=List[BOMIndexItem])
async def list_boms(
    status: Optional[str] = None,
    dplan_no: Optional[str] = None,
    service: SheetsService = Depends(get_service)
):
    """List BOMs with optional filtering."""
    try:
        return service.load_bom_index(status=status, dplan_no=dplan_no)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/bom/import", response_model=ImportResponse)
async def import_boms(service: SheetsService = Depends(get_service)):
    """Auto-import all existing article BOMs into the database."""
    try:
        result = service.auto_import_all_boms()
        return ImportResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============ ALLOCATION ENDPOINTS ============

@app.post("/api/allocate", response_model=AllocateResponse)
async def allocate_boms(request: AllocateRequest, service: SheetsService = Depends(get_service)):
    """Allocate BOMs to a Dyeing Plan."""
    try:
        result = service.allocate_boms(request.uids, request.dplan_no)
        return AllocateResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/unallocate", response_model=dict)
async def unallocate_boms(uids: List[str], service: SheetsService = Depends(get_service)):
    """Unallocate BOMs from their Dyeing Plans."""
    try:
        return service.unallocate_boms(uids)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============ DYEING PLAN ENDPOINTS ============

@app.get("/api/plans", response_model=List[DyeingPlan])
async def get_plans(service: SheetsService = Depends(get_service)):
    """Get all Dyeing Plans."""
    try:
        return service.load_dplans()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=settings.host, port=settings.port)
