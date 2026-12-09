import os
import io
from pydantic import BaseModel
from PIL import Image as PILImage
from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
import threading
import time
from typing import Optional, List
from contextlib import asynccontextmanager
from fastapi import FastAPI, Query, HTTPException
from fastapi.responses import Response, FileResponse
from fastapi.staticfiles import StaticFiles
from datetime import datetime , timedelta 
from data_loader import load_data, get_filter_options , get_range_layout_matrix
from filters import apply_filters_and_paginate
from image_service import (
    index_image_directories,
    find_image_for_style,
    get_cropped_image_bytes,
    _primary_index,
    _fallback_index
)
from openpyxl.drawing.spreadsheet_drawing import OneCellAnchor, AnchorMarker
from openpyxl.drawing.xdr import XDRPositiveSize2D
from openpyxl.utils.units import pixels_to_EMU

FRONTEND_DIST = os.path.join(os.path.dirname(__file__), "frontend", "dist")
FRONTEND_ASSETS = os.path.join(FRONTEND_DIST, "assets")

sync_status = {
    "is_ready": False,
    "step": "Initializing engine...",
    "records": 0,
    "images": 0
}

def run_full_sync(force_excel: bool = False):
    global sync_status
    try:
        sync_status["step"] = "Indexing jewelry image directories..."
        index_image_directories()
        sync_status["images"] = len(_primary_index) + len(_fallback_index)

        sync_status["step"] = "Syncing Excel & SQLite database..."
        df = load_data(force_reload=force_excel)
        sync_status["records"] = len(df)

        sync_status["step"] = "Ready"
        sync_status["is_ready"] = True
        print(f"[INFO] Sync complete ({len(df):,} records). Server ready.")
    except Exception as e:
        sync_status["step"] = f"Error: {e}"
        print(f"[ERROR] Sync failed: {e}")


def daily_2am_scheduler():
    """Sleeps until 2:00 AM every day, then refreshes images, Excel, and SQLite DB."""
    while True:
        now = datetime.now()
        next_run = now.replace(hour=2, minute=0, second=0, microsecond=0)
        if next_run <= now:
            next_run += timedelta(days=1)
        wait_seconds = (next_run - now).total_seconds()
        print(f"[INFO] Next automatic 2:00 AM DB rebuild scheduled in {wait_seconds / 3600:.2f} hrs.")
        time.sleep(wait_seconds)
        print("[INFO] 2:00 AM scheduled sync triggered...")
        run_full_sync(force_excel=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    threading.Thread(target=run_full_sync, kwargs={"force_excel": False}, daemon=True).start()
    threading.Thread(target=daily_2am_scheduler, daemon=True).start()
    yield

app = FastAPI(title="RFID Range Stock Dashboard", lifespan=lifespan)

if os.path.exists(FRONTEND_ASSETS):
    app.mount("/assets", StaticFiles(directory=FRONTEND_ASSETS), name="assets")

@app.get("/")
def serve_home():
    index_file = os.path.join(FRONTEND_DIST, "index.html")
    if os.path.exists(index_file):
        return FileResponse(index_file)
    return {"message": "RFID Stock API is running. Build frontend to view UI."}

@app.get("/api/status")
def api_get_status():
    return sync_status

@app.get("/api/filters")
def api_get_filters():
    """Returns dynamic multi-select values and min/max ranges for sliders."""
    return get_filter_options()

@app.get("/api/image/{design_no}")
def api_get_product_image(design_no: str, full: bool = False):
    """Serves the autocropped primary or fallback thumbnail for the design number."""
    matched_path = find_image_for_style(design_no)
    if not matched_path:
        raise HTTPException(status_code=404, detail="Image not found")
    try:
        img_bytes = get_cropped_image_bytes(matched_path, full_resolution=full)
        media_type = "image/png" if full else "image/jpeg"
        return Response(content=img_bytes, media_type=media_type)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/products")
def api_get_products(
    search: Optional[str] = None,
    image_source: Optional[str] = Query(None),
    # Multi-dropdown filters
    bag_no: Optional[List[str]] = Query(None),
    so_no: Optional[List[str]] = Query(None),
    customer: Optional[List[str]] = Query(None),
    design_no: Optional[List[str]] = Query(None),
    description: Optional[List[str]] = Query(None),
    dia_qlty: Optional[List[str]] = Query(None),
    metal_kt: Optional[List[str]] = Query(None),
    location: Optional[List[str]] = Query(None),
    sublocation: Optional[List[str]] = Query(None),
    shelf: Optional[List[str]] = Query(None),
    self_location: Optional[List[str]] = Query(None),
    rfid: Optional[List[str]] = Query(None),
    set_code: Optional[List[str]] = Query(None),
    cent_sz: Optional[List[str]] = Query(None),
    # Min-max range filters
    min_gross_wt: Optional[float] = None,
    max_gross_wt: Optional[float] = None,
    min_net_wt: Optional[float] = None,
    max_net_wt: Optional[float] = None,
    min_dia_wt: Optional[float] = None,
    max_dia_wt: Optional[float] = None,
    min_center_wt: Optional[float] = None,
    max_center_wt: Optional[float] = None,
    # Pagination
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=12, le=500)
):
    load_data()
    return apply_filters_and_paginate(
        search_query=search,
        image_source=image_source,
        bag_no=bag_no,
        so_no=so_no,
        customer=customer,
        design_no=design_no,
        description=description,
        dia_qlty=dia_qlty,
        metal_kt=metal_kt,
        location=location,
        shelf=shelf,
        self_location=self_location,
        sublocation=sublocation,
        rfid=rfid,
        set_code=set_code,
        cent_sz=cent_sz,
        min_gross_wt=min_gross_wt,
        max_gross_wt=max_gross_wt,
        min_net_wt=min_net_wt,
        max_net_wt=max_net_wt,
        min_dia_wt=min_dia_wt,
        max_dia_wt=max_dia_wt,
        min_center_wt=min_center_wt,
        max_center_wt=max_center_wt,
        page=page,
        page_size=page_size
    )
    
    
@app.post("/api/refresh")
def api_force_refresh():
    run_full_sync(force_excel=True)
    return {"status": "success", "total_records": sync_status["records"]}


@app.get("/api/range-layout")
def api_get_range_layout():
    """Returns the pre-aggregated 7x5 range layout matrix."""
    return get_range_layout_matrix()

class ShortlistItem(BaseModel):
    design_no: str
    location: str = ""

class ExportShortlistRequest(BaseModel):
    items: List[ShortlistItem]

@app.post("/api/export-shortlist")
def api_export_shortlist(payload: ExportShortlistRequest):
    """Generates an Excel workbook with Sr. No., high-res embedded Image, Design Number, and Location."""
    if not payload.items:
        raise HTTPException(status_code=400, detail="No shortlisted items provided")

    wb = Workbook()
    ws = wb.active
    ws.title = "Shortlisted Designs"

    headers = ["Sr. No.", "Image", "Design Number", "Location"]
    ws.append(headers)

    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF", size=11)
    thin_border = Border(
        left=Side(style="thin", color="CBD5E1"),
        right=Side(style="thin", color="CBD5E1"),
        top=Side(style="thin", color="CBD5E1"),
        bottom=Side(style="thin", color="CBD5E1"),
    )

    ws.row_dimensions[1].height = 26
    for col_idx in range(1, 5):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = thin_border

    ws.column_dimensions["A"].width = 10
    ws.column_dimensions["B"].width = 20
    ws.column_dimensions["C"].width = 24
    ws.column_dimensions["D"].width = 22

    img_streams = []  # Keep streams alive until workbook is saved
    MAX_DISPLAY_PX = 115

    for idx, item in enumerate(payload.items, start=1):
        row_num = idx + 1
        ws.row_dimensions[row_num].height = 95

        c1 = ws.cell(row=row_num, column=1, value=idx)
        c2 = ws.cell(row=row_num, column=2, value="")
        c3 = ws.cell(row=row_num, column=3, value=item.design_no)
        c4 = ws.cell(row=row_num, column=4, value=item.location)

        for col_idx, c in enumerate([c1, c2, c3, c4], start=1):
            c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            c.border = thin_border
            if col_idx == 3:
                c.font = Font(bold=True, size=11)

        matched_path = find_image_for_style(item.design_no)
        if matched_path:
            try:
                # 1. Fetch lossless full-resolution autocropped PNG bytes
                raw_bytes = get_cropped_image_bytes(matched_path, full_resolution=True)
                pil_img = PILImage.open(io.BytesIO(raw_bytes))
                orig_w, orig_h = pil_img.size

                # Cap huge scans (e.g., >1000px) to 800px so file size stays fast while remaining ultra-crisp
                if max(orig_w, orig_h) > 800:
                    pil_img.thumbnail((800, 800), PILImage.Resampling.LANCZOS)

                buf = io.BytesIO()
                pil_img.save(buf, format="PNG", optimize=True)
                buf.seek(0)
                img_streams.append(buf)

                # 2. Scale display box proportionally without discarding image pixels
                scale = min(MAX_DISPLAY_PX / orig_w, MAX_DISPLAY_PX / orig_h, 1.0)
                disp_w = round(orig_w * scale)
                disp_h = round(orig_h * scale)

                # Column B width=20 (~145px) and row height=95pt (~127px)
                cell_w_px = 145
                cell_h_px = 127
                x_offset_px = max(0, (cell_w_px - disp_w) // 2)
                y_offset_px = max(0, (cell_h_px - disp_h) // 2)

                xl_img = XLImage(buf)
                xl_img.width = disp_w
                xl_img.height = disp_h

                # AnchorMarker uses 0-based indices (Column B = 1, Row = row_num - 1)
                marker = AnchorMarker(
                    col=1,
                    colOff=pixels_to_EMU(x_offset_px),
                    row=row_num - 1,
                    rowOff=pixels_to_EMU(y_offset_px),
                )
                ext = XDRPositiveSize2D(
                    cx=pixels_to_EMU(disp_w),
                    cy=pixels_to_EMU(disp_h),
                )
                xl_img.anchor = OneCellAnchor(_from=marker, ext=ext)
                ws.add_image(xl_img)
            except Exception as e:
                print(f"[WARNING] Could not embed image for {item.design_no}: {e}")

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)

    filename = f"Shortlisted_Designs_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    return Response(
        content=output.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
    
    
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8003, reload=True)