from pyproj import Transformer, CRS
import math

# 上海2000坐标系参数（来源：上海规划资源）
central_meridian = 121 + 27/60 + 52/3600
origin_lon = 121 + 28/60 + 1/3600
origin_lat = 31 + 14/60 + 7/3600

print(f"中央子午线: {central_meridian:.8f}")
print(f"原点: {origin_lon:.8f}, {origin_lat:.8f}")

# 上海2000-like 投影
proj_str_sh2000 = f"+proj=tmerc +lat_0={origin_lat} +lon_0={central_meridian} +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs"
print(f"\nProj string (SH2000-like): {proj_str_sh2000}")

crs_sh2000 = CRS.from_proj4(proj_str_sh2000)
crs_wgs84 = CRS.from_epsg(4326)

transformer = Transformer.from_crs(crs_sh2000, crs_wgs84, always_xy=True)

points = [(-2722.47, -6720.51), (-1218.18, -12273.94), (-864.93, -4394.14)]
for x, y in points:
    lon, lat = transformer.transform(x, y)
    print(f"({x}, {y}) -> WGS84: ({lon:.6f}, {lat:.6f})")

# npm 包中的上海城建坐标系参数
print("\n--- 上海城建坐标系（Krassovsky）---")
proj_str_chengjian = "+proj=tmerc +lat_0=31.23418348890005 +lon_0=121.4666666666998 +k=1 +x_0=-47.868 +y_0=-136.531 +ellps=krass +units=m +no_defs"
crs_cj = CRS.from_proj4(proj_str_chengjian)
transformer2 = Transformer.from_crs(crs_cj, crs_wgs84, always_xy=True)
for x, y in points:
    lon, lat = transformer2.transform(x, y)
    print(f"({x}, {y}) -> WGS84: ({lon:.6f}, {lat:.6f})")
