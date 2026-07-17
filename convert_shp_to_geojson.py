"""
将上海城建坐标系的 shapefile 转换为 GCJ-02 坐标系的 GeoJSON，
以便直接在高德地图 / 本地勾边工具中加载。

使用的上海城建坐标系参数（来自公开资料，需用控制点校验）：
  投影：Transverse Mercator
  中央经线：121.4666666666998°
  原点纬度：31.23418348890005°
  东偏移：-47.868 m
  北偏移：-136.531 m
  椭球：Krassovsky (a=6378245, f=1/298.3)
"""
import json
import os
import math
import shapefile
from pyproj import Transformer, CRS

# ----------------- 上海城建坐标系 -> WGS84 -----------------
SH_CITY_PROJ = (
    "+proj=tmerc "
    "+lat_0=31.23418348890005 "
    "+lon_0=121.4666666666998 "
    "+k=1 "
    "+x_0=-47.868 "
    "+y_0=-136.531 "
    "+ellps=krass "
    "+units=m "
    "+no_defs"
)

# ----------------- WGS84 -> GCJ-02 -----------------
PI = math.pi
A = 6378245.0
EE = 0.00669342162296594323


def _transform_lat(x: float, y: float) -> float:
    ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * PI) + 20.0 * math.sin(2.0 * x * PI)) * 2.0 / 3.0
    ret += (20.0 * math.sin(y * PI) + 40.0 * math.sin(y / 3.0 * PI)) * 2.0 / 3.0
    ret += (160.0 * math.sin(y / 12.0 * PI) + 320.0 * math.sin(y * PI / 30.0)) * 2.0 / 3.0
    return ret


def _transform_lng(x: float, y: float) -> float:
    ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * PI) + 20.0 * math.sin(2.0 * x * PI)) * 2.0 / 3.0
    ret += (20.0 * math.sin(x * PI) + 40.0 * math.sin(x / 3.0 * PI)) * 2.0 / 3.0
    ret += (150.0 * math.sin(x / 12.0 * PI) + 300.0 * math.sin(x / 30.0 * PI)) * 2.0 / 3.0
    return ret


def wgs84_to_gcj02(lng: float, lat: float) -> tuple[float, float]:
    if not (73.66 < lng < 135.05 and 3.86 < lat < 53.55):
        return lng, lat
    d_lat = _transform_lat(lng - 105.0, lat - 35.0)
    d_lng = _transform_lng(lng - 105.0, lat - 35.0)
    rad_lat = lat / 180.0 * PI
    magic = 1 - EE * math.sin(rad_lat) ** 2
    sqrt_magic = math.sqrt(magic)
    d_lat = (d_lat * 180.0) / ((A * (1 - EE)) / (magic * sqrt_magic) * PI)
    d_lng = (d_lng * 180.0) / (A / sqrt_magic * math.cos(rad_lat) * PI)
    return lng + d_lng, lat + d_lat


def main():
    base_dir = "/Volumes/Elements/Trae开发项目/2026项目/徐汇-地图勾边程序"
    src_dir = os.path.join(base_dir, "Refer", "小区GIS数据（旧）")
    out_dir = os.path.join(base_dir, "output")
    os.makedirs(out_dir, exist_ok=True)

    crs_src = CRS.from_proj4(SH_CITY_PROJ)
    crs_wgs84 = CRS.from_epsg(4326)
    transformer = Transformer.from_crs(crs_src, crs_wgs84, always_xy=True)

    for name in ["xq_polygon", "xq", "mpz"]:
        shp_path = os.path.join(src_dir, f"{name}.shp")
        print(f"\n处理: {name}.shp")
        sf = shapefile.Reader(shp_path, encoding='gbk')
        fields = [f[0] for f in sf.fields[1:]]  # 去掉 DeletionFlag

        features = []
        for shape_record in sf.iterShapeRecords():
            shape = shape_record.shape
            record = shape_record.record
            props = {fields[i]: record[i] for i in range(len(fields))}

            # 转换几何坐标
            coords = []
            if shape.shapeType == 5:  # Polygon
                # shape.parts 表示每个 ring 的起始点索引
                parts = list(shape.parts) + [len(shape.points)]
                rings = []
                for i in range(len(parts) - 1):
                    ring = shape.points[parts[i]:parts[i + 1]]
                    ring_wgs = []
                    for x, y in ring:
                        lon, lat = transformer.transform(x, y)
                        lon_gcj, lat_gcj = wgs84_to_gcj02(lon, lat)
                        ring_wgs.append([lon_gcj, lat_gcj])
                    rings.append(ring_wgs)
                geom = {"type": "Polygon", "coordinates": rings}
            elif shape.shapeType == 1:  # Point
                x, y = shape.points[0]
                lon, lat = transformer.transform(x, y)
                lon_gcj, lat_gcj = wgs84_to_gcj02(lon, lat)
                geom = {"type": "Point", "coordinates": [lon_gcj, lat_gcj]}
            else:
                continue

            features.append({
                "type": "Feature",
                "properties": props,
                "geometry": geom
            })

        geojson = {
            "type": "FeatureCollection",
            "name": name,
            "crs": {"type": "name", "properties": {"name": "urn:ogc:def:crs:EPSG::4490"}},
            "features": features
        }

        out_path = os.path.join(out_dir, f"{name}_gcj02.geojson")
        with open(out_path, 'w', encoding='utf-8') as f:
            json.dump(geojson, f, ensure_ascii=False, indent=2)
        print(f"  输出: {out_path}  共 {len(features)} 条要素")

        # 打印前 3 条样例的 GCJ-02 坐标
        for feat in features[:3]:
            coords = feat["geometry"]["coordinates"]
            if feat["geometry"]["type"] == "Polygon":
                sample = coords[0][0]
            else:
                sample = coords
            sect_name = feat["properties"].get("SECT_NAME_", feat["properties"].get("UNIT_ADDR", ""))
            print(f"  样例 {sect_name}: {sample[0]:.6f}, {sample[1]:.6f}")


if __name__ == "__main__":
    main()
