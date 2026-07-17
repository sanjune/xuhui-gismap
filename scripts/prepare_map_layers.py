#!/usr/bin/env python3
"""
一键准备主地图所需的全部静态图层数据到 public/：
1. 小区点：从 Refer/xq_GPS.xlsx 转换 WGS84 -> GCJ-02
2. 门牌幢点：清理 output/mpz_gcj02.geojson 中的无效坐标
3. 小区勾边：复制 output/xq_polygon_gcj02.geojson 到 public/
4. 街镇勾边：public/street-boundaries.json 已存在，无需处理
"""
import json
import shutil
from pathlib import Path

from convert_xq_gps import convert as convert_xq_gps


def clean_mpz_geojson(input_path: Path, output_path: Path) -> None:
    """过滤掉坐标为 Infinity/NaN 的门牌幢点。"""
    with open(input_path, "r", encoding="utf-8") as f:
        # 允许 JSON 中的 Infinity/NaN 常量，解析为 None
        data = json.load(f, parse_constant=lambda c: None)

    valid_features = []
    for feature in data.get("features", []):
        coords = feature.get("geometry", {}).get("coordinates", [])
        if len(coords) >= 2 and coords[0] is not None and coords[1] is not None:
            valid_features.append(feature)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(
            {"type": "FeatureCollection", "features": valid_features},
            f,
            ensure_ascii=False,
            indent=2,
        )

    print(f"已清理 {len(valid_features)} 个门牌幢点 -> {output_path}")


def copy_file(input_path: Path, output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(input_path, output_path)
    print(f"已复制 -> {output_path}")


def main() -> None:
    root = Path(__file__).resolve().parent.parent

    # 1. 小区点
    convert_xq_gps(
        root / "Refer" / "xq_GPS.xlsx",
        root / "public" / "xq_points_gcj02.geojson",
    )

    # 2. 门牌幢点
    clean_mpz_geojson(
        root / "output" / "mpz_gcj02.geojson",
        root / "public" / "mpz_points_gcj02.geojson",
    )

    # 3. 小区勾边
    copy_file(
        root / "output" / "xq_polygon_gcj02.geojson",
        root / "public" / "xq_polygons_gcj02.geojson",
    )

    print("\n全部图层数据准备完成。")


if __name__ == "__main__":
    main()
