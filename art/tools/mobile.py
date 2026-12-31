from pathlib import Path
from PIL import Image, ImageOps, ImageDraw
import json
root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
output = root / "mobile"
output.mkdir(exist_ok=True)
records = []
for asset in manifest["assets"]:
    if asset["status"] != "done":
        continue
    image = Image.open(root / asset["path"]).convert("RGBA")
    category = asset["category"]
    if asset['asset_id'] not in ('UI-ui_hud_stats','UI-ui_timer_ring','UI-ui_choice_button'):
        background = Image.new("RGBA", image.size, "#E7D9BC")
        background.alpha_composite(image)
        image = background.convert("RGB")
    if category == "人物表情差分":
        image.thumbnail((512,512), Image.Resampling.LANCZOS)
    elif category in ("人物", "背景", "结局卡", "动作分镜"):
        canvas = Image.new("RGB", (720,1280), "#E7D9BC")
        resized = ImageOps.contain(image, (720,1000 if category=="结局卡" else 960), Image.Resampling.LANCZOS)
        offset = ((720-resized.width)//2, 72)
        canvas.paste(resized, offset)
        draw = ImageDraw.Draw(canvas)
        draw.line((54,1110,666,1110), fill="#B08A4A", width=2)
        image = canvas
    else:
        image.thumbnail((720,1280), Image.Resampling.LANCZOS)
    target = output / category / (asset["asset_id"] + ".webp")
    target.parent.mkdir(exist_ok=True)
    image.save(target, "WEBP", quality=85, method=6)
    records.append({"asset_id":asset["asset_id"],"path":str(target.relative_to(root)).replace("\\","/"),"width":image.width,"height":image.height,"bytes":target.stat().st_size,"layout":"portrait-contain" if image.size==(720,1280) else "native-ratio","safeArea":{"left":54,"right":54,"top":72,"bottom":170} if image.size==(720,1280) else None})
(root/"mobile_manifest.json").write_text(json.dumps({"version":1,"note":"图片按需加载。竖屏构图完整保留，文字与按钮放在空白区。WebP 为发布用，PNG 为美术参考。","assets":records,"totalBytes":sum(row["bytes"] for row in records)},ensure_ascii=False,indent=2),encoding="utf-8")
print("mobile",len(records),"bytes",sum(row["bytes"] for row in records))
