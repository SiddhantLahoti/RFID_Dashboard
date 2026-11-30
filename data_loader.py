import os
import pandas as pd
from threading import Lock
from config import (
    EXCEL_FILE, EXCEL_SHEET_NAME, EXCEL_SKIP_ROWS,
    COL_RFID, COL_BAG_NO, COL_SO_NO, COL_CUSTOMER, COL_DESIGN_NO,
    COL_DESCRIPTION, COL_DIA_QLTY, COL_METAL_KT,
    COL_GROSS_WT, COL_NET_WT, COL_DIA_WT, COL_CENTER_WT,
    COL_SET_CODE, COL_CENT_SZ, COL_SUBLOCATION, COL_LOCATION
)
from image_service import get_image_source_for_style
import re

COLUMNS_7 = [
    "Basic", "AUP / AUR", "USM", "ROW", 
    "EU/FR", "R&D / Colour", "R&D / Color / NEWPD"
]

ROWS_5 = [
    "Bangle/Bracelet/Necklace", 
    "Earring", 
    "Pendant", 
    "Ring", 
    "Sets"
]

_df_cache = None
_filter_options_cache = {}
_last_mtime = 0
_lock = Lock()

def clean_str(val) -> str:
    if pd.isna(val) or val is None:
        return ""
    s = str(val).strip()
    return "" if s in ["-", "nan", "None", "\t"] else s

def clean_numeric(series: pd.Series) -> pd.Series:
    """Fixes typos like 'O.25' (capital O instead of 0) or trailing dots like '0.10.'"""
    cleaned = (
        series.astype(str)
        .str.strip()
        .str.replace("O", "0", regex=False)
        .str.replace("o", "0", regex=False)
        .str.rstrip(".")
    )
    return pd.to_numeric(cleaned, errors="coerce").fillna(0.0)

def load_data(force_reload: bool = False) -> pd.DataFrame:
    global _df_cache, _filter_options_cache, _last_mtime

    with _lock:
        mtime = os.path.getmtime(EXCEL_FILE) if os.path.exists(EXCEL_FILE) else 0
        needs_reload = _df_cache is None or force_reload or (_last_mtime != mtime)

        if needs_reload:
            print(f"[INFO] Loading Excel: {EXCEL_FILE} (Sheet: {EXCEL_SHEET_NAME})...")
            df = pd.read_excel(
                EXCEL_FILE,
                sheet_name=EXCEL_SHEET_NAME,
                skiprows=EXCEL_SKIP_ROWS
            )

            # 1. Clean String Columns
            str_cols = [
                COL_RFID, COL_BAG_NO, COL_SO_NO, COL_CUSTOMER,
                COL_DESIGN_NO, COL_DESCRIPTION, COL_DIA_QLTY,
                COL_METAL_KT, COL_SET_CODE, COL_CENT_SZ,
                COL_SUBLOCATION, COL_LOCATION
            ]
            for col in str_cols:
                if col in df.columns:
                    df[col] = df[col].apply(clean_str)

            # Normalize RFID and Bag/SO codes as clear text strings
            df[COL_RFID] = df[COL_RFID].astype(str).str.strip()
            df = df[df[COL_RFID] != ""].drop_duplicates(subset=[COL_RFID]).copy()

            # 2. Clean Numeric Columns (K to N)
            df[COL_GROSS_WT] = clean_numeric(df[COL_GROSS_WT])
            df[COL_NET_WT] = clean_numeric(df[COL_NET_WT])
            df[COL_DIA_WT] = clean_numeric(df[COL_DIA_WT])
            df[COL_CENTER_WT] = clean_numeric(df[COL_CENTER_WT])

            # 3. Tag image availability
            print("[INFO] Tagging image source availability for designs...")
            df["image_source"] = df[COL_DESIGN_NO].apply(get_image_source_for_style)

            _df_cache = df
            _last_mtime = mtime

            # 4. Generate Filter Metadata & Min-Max Bounds
            def get_uniques(col_name):
                if col_name not in df.columns:
                    return []
                return sorted([x for x in df[col_name].unique() if x])

            _filter_options_cache = {
                "dropdowns": {
                    "bag_no": get_uniques(COL_BAG_NO),
                    "so_no": get_uniques(COL_SO_NO),
                    "customer": get_uniques(COL_CUSTOMER),
                    "design_no": get_uniques(COL_DESIGN_NO),
                    "description": get_uniques(COL_DESCRIPTION),
                    "dia_qlty": get_uniques(COL_DIA_QLTY),
                    "metal_kt": get_uniques(COL_METAL_KT),
                    "location": get_uniques(COL_LOCATION),
                    "sublocation": get_uniques(COL_SUBLOCATION),
                    "rfid": get_uniques(COL_RFID),
                    "set_code": get_uniques(COL_SET_CODE),
                    "cent_sz": get_uniques(COL_CENT_SZ),
                },
                "ranges": {
                    "min_gross_wt": float(df[COL_GROSS_WT].min()),
                    "max_gross_wt": float(df[COL_GROSS_WT].max()),
                    "min_net_wt": float(df[COL_NET_WT].min()),
                    "max_net_wt": float(df[COL_NET_WT].max()),
                    "min_dia_wt": float(df[COL_DIA_WT].min()),
                    "max_dia_wt": float(df[COL_DIA_WT].max()),
                    "min_center_wt": float(df[COL_CENTER_WT].min()),
                    "max_center_wt": float(df[COL_CENTER_WT].max()),
                }
            }
            print(f"[INFO] Engine ready: Loaded {len(df):,} items.")

    return _df_cache

def get_filter_options() -> dict:
    global _filter_options_cache
    if not _filter_options_cache:
        load_data()
    return _filter_options_cache

def classify_location_cell(loc_str: str, desc: str = ""):
    """Maps a physical location code into the 7x5 cabinet grid."""
    loc = str(loc_str).strip()
    is_lgd = loc.upper().startswith("L-") or loc.upper().startswith("L -")
    norm = loc[2:].strip() if is_lgd else loc
    parts = [p.upper() for p in re.split(r'[- _/]+', norm) if p]

    # 1. Classify Column (Market / Division)
    if any(p in ['BASIC'] for p in parts):
        col = 'Basic'
    elif any(p in ['AUP', 'AUR'] for p in parts):
        col = 'AUP / AUR'
    elif any(p in ['USM', 'MD'] for p in parts):
        col = 'USM'
    elif any(p in ['ROW'] for p in parts):
        col = 'ROW'
    elif any(p in ['EU', 'FR', 'EUFR'] for p in parts):
        col = 'EU/FR'
    elif any('NEW' in p for p in parts):
        col = 'R&D / Color / NEWPD'
    elif any(p in ['COLLECTION', 'COL', 'COLL', 'CALLECTION', 'RND'] for p in parts):
        col = 'R&D / Colour'
    else:
        col = 'Basic'

    # 2. Classify Row (Jewelry Category)
    row = None
    for p in parts[1:]:
        if p in ['R', 'RNG', 'RING', 'RNB']:
            row = 'Ring'
            break
        elif p in ['E', 'ER', 'ERN', 'EARRING']:
            row = 'Earring'
            break
        elif p in ['P', 'PND', 'PENDANT']:
            row = 'Pendant'
            break
        elif p in ['S', 'SET', 'SETS']:
            row = 'Sets'
            break
        elif p in ['BN', 'BR', 'N', 'BNG', 'BRC', 'NEC', 'NECP', 'POUCH', 'ROLL']:
            row = 'Bangle/Bracelet/Necklace'
            break

    # Fallback to item Description column if location didn't have category token
    if not row:
        desc_u = str(desc).upper().strip()
        if desc_u in ['RNG', 'RNB']:
            row = 'Ring'
        elif desc_u in ['ERN', 'ERP']:
            row = 'Earring'
        elif desc_u in ['PND', 'COMPN']:
            row = 'Pendant'
        elif desc_u in ['BNG', 'BRC', 'NEC', 'NECP', 'BOBRC', 'CHM', 'ANK']:
            row = 'Bangle/Bracelet/Necklace'
        elif 'SET' in desc_u:
            row = 'Sets'
        else:
            row = 'Ring'

    origin = 'LGD' if is_lgd else 'Mined'
    return col, row, origin

_range_layout_cache = None

def get_range_layout_matrix() -> dict:
    """Builds and caches the 7x5 cabinet layout with tray counts and piece counts."""
    global _range_layout_cache
    if _range_layout_cache is not None:
        return _range_layout_cache

    df = load_data()
    matrix = {
        col: {
            row: {
                "Mined": {"total_pcs": 0, "trays": []},
                "LGD": {"total_pcs": 0, "trays": []}
            }
            for row in ROWS_5
        }
        for col in COLUMNS_7
    }

    # Group by location and compute tray pieces
    tray_counts = df.groupby([COL_LOCATION, COL_DESCRIPTION]).size().reset_index(name='count')
    
    for _, item in tray_counts.iterrows():
        loc = item[COL_LOCATION]
        desc = item[COL_DESCRIPTION]
        cnt = int(item['count'])
        if not loc:
            continue

        c, r, o = classify_location_cell(loc, desc)
        if c in matrix and r in matrix[c] and o in matrix[c][r]:
            matrix[c][r][o]["total_pcs"] += cnt
            
            # Check if tray is already recorded in list
            existing = next((t for t in matrix[c][r][o]["trays"] if t["location"] == loc), None)
            if existing:
                existing["count"] += cnt
            else:
                matrix[c][r][o]["trays"].append({"location": loc, "count": cnt})

    # Sort trays inside each cell alphabetically
    for c in COLUMNS_7:
        for r in ROWS_5:
            for o in ["Mined", "LGD"]:
                matrix[c][r][o]["trays"].sort(key=lambda x: x["location"])

    _range_layout_cache = {
        "columns": COLUMNS_7,
        "rows": ROWS_5,
        "matrix": matrix
    }
    return _range_layout_cache