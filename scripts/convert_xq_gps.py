#!/usr/bin/env python3
"""
将 Refer/xq_GPS.xlsx 中的小区点 WGS84 坐标转换为高德 GCJ-02 坐标，
输出为 public/xq_points_gcj02.geojson，供主地图“小区点”图层直接加载。
"""
import json
import math
import os
from pathlib import Path

try:
    import openpyxl
except ImportError as e:  # pragma: no cover
    raise ImportError("请先安装 openpyxl: pip install openpyxl") from e

PI = math.pi
A = 6378245.0
EE = 0.00669342162296594323


def _transform_lat(x: float, y: float) -> float:
    ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * PI) + 20.0 * math.sin(2.0 * x * PI)) * 2.0 / 3.0
    ret += (20.0 * math.sin(y * PI) + 40.0 * math.sin(y / 3.0 * PI)) * 2.0 / 3.0
    ret += (160.0 * math.sin(y / 12.0 * PI) + 320 * math.sin(y * PI / 30.0)) * 2.0 / 3.0
    return ret


def _transform_lng(x: float, y: float) -> float:
    ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * PI) + 20.0 * math.sin(2.0 * x * PI)) * 2.0 / 3.0
    ret += (20.0 * math.sin(x * PI) + 40.0 * math.sin(x / 3.0 * PI)) * 2.0 / 3.0
    ret += (150.0 * math.sin(x / 12.0 * PI) + 300 * math.sin(x / 30.0 * PI)) * 2.0 / 3.0
    return ret


def wgs84_to_gcj02(lng: float, lat: float) -> tuple[float, float]:
    """WGS84 -> GCJ-02（高德、腾讯地图使用的火星坐标系）。"""
    if not (72.004 <= lng <= 137.8347 and 0.8293 <= lat <= 55.8271):
        return lng, lat

    d_lat = _transform_lat(lng - 105.0, lat - 35.0)
    d_lng = _transform_lng(lng - 105.0, lat - 35.0)
    rad_lat = lat / 180.0 * PI
    magic = 1 - EE * math.sin(rad_lat) ** 2
    sqrt_magic = math.sqrt(magic)
    d_lat = (d_lat * 180.0) / ((A * (1 - EE)) / (magic * sqrt_magic) * PI)
    d_lng = (d_lng * 180.0) / (A / sqrt_magic * math.cos(rad_lat) * PI)
    return lng + d_lng, lat + d_lat


def parse_coordinate(value) -> float | None:
    """统一解析 Excel 单元格为浮点数，过滤空值与异常。"""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        if math.isnan(value) or math.isinf(value):
            return None
        return float(value)
    s = str(value).strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def convert(input_path: Path, output_path: Path) -> None:
    wb = openpyxl.load_workbook(input_path, read_only=True, data_only=True)
    ws = wb.active

    # 读取表头并定位列索引
    header = [cell for cell in next(ws.iter_rows(values_only=True))]
    try:
        idx_x = header.index("GPS-X")
        idx_y = header.index("GPS-Y")
    except ValueError as e:
        raise ValueError(f"xq_GPS.xlsx 缺少 GPS-X/GPS-Y 列，当前表头: {header}") from e

    features: list[dict] = []
    skipped = 0

    for row in ws.iter_rows(values_only=True, min_row=2):
        if not row:
            continue
        props = {}
        for i, key in enumerate(header):
            if i < len(row):
                props[key] = row[i]

        lng = parse_coordinate(row[idx_x])
        lat = parse_coordinate(row[idx_y])
        if lng is None or lat is None:
            skipped += 1
            continue

        gcj_lng, gcj_lat = wgs84_to_gcj02(lng, lat)
        features.append({
            "type": "Feature",
            "properties": props,
            "geometry": {
                "type": "Point",
                "coordinates": [round(gcj_lng, 8), round(gcj_lat, 8)],
            },
        })

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, indent=2)

    print(f"已转换 {len(features)} 个小区点 -> {output_path}（跳过 {skipped} 条无效记录）")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    convert(
        input_path=root / "Refer" / "xq_GPS.xlsx",
        output_path=root / "public" / "xq_points_gcj02.geojson",
    )
