import shapefile
import os

dir_path = "/Volumes/Elements/Trae开发项目/2026项目/徐汇-地图勾边程序/Refer/小区GIS数据（旧）"
for name in ["xq_polygon", "xq", "mpz"]:
    shp_path = os.path.join(dir_path, f"{name}.shp")
    print(f"\n=== {name} ===")
    try:
        sf = shapefile.Reader(shp_path, encoding='gbk')
        print(f"Shape type: {sf.shapeType}")
        print(f"Record count: {len(sf)}")
        print(f"Fields: {[f[0] for f in sf.fields]}")
        shapes = sf.shapes()
        if shapes:
            all_points = []
            for s in shapes[:200]:
                all_points.extend(s.points)
            xs = [p[0] for p in all_points]
            ys = [p[1] for p in all_points]
            print(f"Sample coords X range: {min(xs):.3f} ~ {max(xs):.3f}")
            print(f"Sample coords Y range: {min(ys):.3f} ~ {max(ys):.3f}")
            print(f"First record: {sf.record(0).as_dict()}")
            print(f"First shape points count: {len(shapes[0].points)}")
            print(f"First shape points first 3: {shapes[0].points[:3]}")
    except Exception as e:
        print(f"Error: {e}")
