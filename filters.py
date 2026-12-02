import math
import sqlite3
from typing import Optional, List, Dict, Tuple, Any
from config import (
    DB_FILE,
    COL_RFID, COL_BAG_NO, COL_SO_NO, COL_CUSTOMER, COL_DESIGN_NO,
    COL_DESCRIPTION, COL_DIA_QLTY, COL_METAL_KT,
    COL_GROSS_WT, COL_NET_WT, COL_DIA_WT, COL_CENTER_WT,
    COL_SET_CODE, COL_CENT_SZ, COL_SUBLOCATION, COL_LOCATION, COL_SHELF, COL_SELF_LOCATION
)

SEARCHABLE_COLS = [
    COL_DESIGN_NO, COL_BAG_NO, COL_SO_NO, COL_CUSTOMER,
    COL_DESCRIPTION, COL_LOCATION, COL_SUBLOCATION, COL_RFID
]


def _build_where_clause(
    search_query: Optional[str],
    image_source: Optional[str],
    dropdown_filters: Dict[str, Tuple[str, Optional[List[str]]]],
    range_filters: List[Tuple[str, str, Optional[float]]],
    exclude_dropdown_key: Optional[str] = None
) -> Tuple[str, List[Any]]:
    """Builds a parameterized SQL WHERE clause and parameter list."""
    clauses: List[str] = []
    params: List[Any] = []

    # 1. Global Keyword Search
    if search_query and search_query.strip():
        q = f"%{search_query.strip().lower()}%"
        or_parts = [f'LOWER(COALESCE("{col}", \'\')) LIKE ?' for col in SEARCHABLE_COLS]
        clauses.append(f"({' OR '.join(or_parts)})")
        params.extend([q] * len(SEARCHABLE_COLS))

    # 2. Multi-Select Dropdowns (OR within field, AND across fields)
    for key, (col_name, vals) in dropdown_filters.items():
        if key == exclude_dropdown_key or not vals:
            continue
        placeholders = ", ".join(["?"] * len(vals))
        clauses.append(f'"{col_name}" IN ({placeholders})')
        params.extend(vals)

    # 3. Numeric Min-Max Range Filters
    for col_name, op, val in range_filters:
        if val is not None:
            clauses.append(f'"{col_name}" {op} ?')
            params.append(val)

    # 4. Image Source Filter
    if image_source in ["primary", "secondary", "none"]:
        clauses.append('"image_source" = ?')
        params.append(image_source)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    return where_sql, params


def apply_filters_and_paginate(
    df=None,  # Kept optional for backward compatibility
    search_query: Optional[str] = None,
    image_source: Optional[str] = None,
    # Multi-Dropdown Filters
    bag_no: Optional[List[str]] = None,
    so_no: Optional[List[str]] = None,
    customer: Optional[List[str]] = None,
    design_no: Optional[List[str]] = None,
    description: Optional[List[str]] = None,
    dia_qlty: Optional[List[str]] = None,
    metal_kt: Optional[List[str]] = None,
    location: Optional[List[str]] = None,
    sublocation: Optional[List[str]] = None,
    shelf: Optional[List[str]] = None,
    self_location: Optional[List[str]] = None,
    rfid: Optional[List[str]] = None,
    set_code: Optional[List[str]] = None,
    cent_sz: Optional[List[str]] = None,
    # Min-Max Range Filters
    min_gross_wt: Optional[float] = None,
    max_gross_wt: Optional[float] = None,
    min_net_wt: Optional[float] = None,
    max_net_wt: Optional[float] = None,
    min_dia_wt: Optional[float] = None,
    max_dia_wt: Optional[float] = None,
    min_center_wt: Optional[float] = None,
    max_center_wt: Optional[float] = None,
    # Pagination
    page: int = 1,
    page_size: int = 24
) -> dict:
    dropdown_filters = {
        "bag_no": (COL_BAG_NO, bag_no),
        "so_no": (COL_SO_NO, so_no),
        "customer": (COL_CUSTOMER, customer),
        "design_no": (COL_DESIGN_NO, design_no),
        "description": (COL_DESCRIPTION, description),
        "dia_qlty": (COL_DIA_QLTY, dia_qlty),
        "metal_kt": (COL_METAL_KT, metal_kt),
        "location": (COL_LOCATION, location),
        "sublocation": (COL_SUBLOCATION, sublocation),
        "shelf": (COL_SHELF, shelf),
        "self_location": (COL_SELF_LOCATION, self_location),
        "rfid": (COL_RFID, rfid),
        "set_code": (COL_SET_CODE, set_code),
        "cent_sz": (COL_CENT_SZ, cent_sz),
    }

    range_filters = [
        (COL_GROSS_WT, ">=", min_gross_wt),
        (COL_GROSS_WT, "<=", max_gross_wt),
        (COL_NET_WT, ">=", min_net_wt),
        (COL_NET_WT, "<=", max_net_wt),
        (COL_DIA_WT, ">=", min_dia_wt),
        (COL_DIA_WT, "<=", max_dia_wt),
        (COL_CENTER_WT, ">=", min_center_wt),
        (COL_CENTER_WT, "<=", max_center_wt),
    ]

    with sqlite3.connect(DB_FILE) as conn:
        conn.row_factory = sqlite3.Row

        # 1. Total matching item count
        where_sql, params = _build_where_clause(
            search_query, image_source, dropdown_filters, range_filters
        )
        total_items = conn.execute(
            f"SELECT COUNT(*) FROM items {where_sql}", params
        ).fetchone()[0]

        total_pages = math.ceil(total_items / page_size) if total_items > 0 else 1
        page = max(1, min(page, total_pages))
        offset = (page - 1) * page_size

        # 2. Fetch paginated items sorted by LOCATION (blank locations at bottom)
        rows = conn.execute(
            f'''
            SELECT * FROM items
            {where_sql}
            ORDER BY
                CASE WHEN COALESCE("{COL_LOCATION}", '') = '' THEN 1 ELSE 0 END ASC,
                "{COL_LOCATION}" ASC,
                "{COL_DESIGN_NO}" ASC
            LIMIT ? OFFSET ?
            ''',
            params + [page_size, offset]
        ).fetchall()

        items = [
            {k: ("" if v is None else v) for k, v in dict(row).items()}
            for row in rows
        ]

        # 3. Cascading dropdown options (excluding each field's own filter to preserve OR multi-select)
        dynamic_options: Dict[str, List[str]] = {}
        for target_key, (target_col, _) in dropdown_filters.items():
            sub_where, sub_params = _build_where_clause(
                search_query, image_source, dropdown_filters, range_filters,
                exclude_dropdown_key=target_key
            )
            non_empty_cond = f'COALESCE("{target_col}", \'\') != \'\''
            full_where = f"{sub_where} AND {non_empty_cond}" if sub_where else f"WHERE {non_empty_cond}"

            distinct_rows = conn.execute(
                f'SELECT DISTINCT "{target_col}" FROM items {full_where}',
                sub_params
            ).fetchall()

            vals = [str(r[0]) for r in distinct_rows if r[0] is not None and str(r[0]).strip()]
            if target_key == "shelf":
                vals = sorted(vals, key=lambda x: int(x) if x.isdigit() else 999)
            else:
                vals = sorted(vals)
            dynamic_options[target_key] = vals

    return {
        "page": page,
        "page_size": page_size,
        "total_items": total_items,
        "total_pages": total_pages,
        "items": items,
        "available_options": dynamic_options
    }