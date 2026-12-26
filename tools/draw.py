# -*- coding: utf-8 -*-
"""用本機 ComfyUI（Z-Image Turbo）畫頭像與物品圖。
用法：python tools/draw.py av            畫全部頭像（已有的跳過）
      python tools/draw.py it water rice 只畫指定的（會重畫）
      python tools/draw.py it water:123  指定種子重畫
提示詞在 tools/art_list.json。需要 pip install pillow。頭像放進 img/av，物品圖直接貼回 img/items.webp。"""
import io, json, os, sys, time, urllib.parse, urllib.request, zlib
from PIL import Image
HOST = "http://127.0.0.1:8188"
HERE = os.path.dirname(os.path.abspath(__file__)); L = json.load(open(os.path.join(HERE, "art_list.json"), encoding="utf-8"))
SIZE = {"av": 768, "it": 512}; OUT = {"av": 384, "it": 160}; SHEET = os.path.join(HERE, "..", "img", "items.webp")

def wf(prompt, seed, prefix, px):
    n = lambda c, **i: {"class_type": c, "inputs": i}
    return {"1": n("UNETLoader", unet_name="z_image_turbo_fp8_e4m3fn.safetensors", weight_dtype="default"),
            "2": n("CLIPLoader", clip_name="qwen_3_4b.safetensors", type="lumina2"), "3": n("VAELoader", vae_name="ae.safetensors"),
            "4": n("ModelSamplingAuraFlow", model=["1", 0], shift=3.0), "5": n("CLIPTextEncode", clip=["2", 0], text=prompt),
            "6": n("ConditioningZeroOut", conditioning=["5", 0]), "7": n("EmptySD3LatentImage", width=px, height=px, batch_size=1),
            "8": n("KSampler", model=["4", 0], positive=["5", 0], negative=["6", 0], latent_image=["7", 0], seed=seed, steps=9, cfg=1.0, sampler_name="res_multistep", scheduler="simple", denoise=1.0),
            "9": n("VAEDecode", samples=["8", 0], vae=["3", 0]), "10": n("SaveImage", images=["9", 0], filename_prefix=prefix)}

def main():
    kind = sys.argv[1]; names = sys.argv[2:]; out = os.path.join(HERE, "..", "img", "av"); os.makedirs(out, exist_ok=True)
    if kind == "it" and not names: return print("物品圖請指定名稱，例如：python tools/draw.py it hoe")
    for a in names or list(L[kind]):
        code, _, sd = a.partition(":"); path = os.path.join(out, code + ".webp")
        if not names and os.path.exists(path): continue
        seed = int(sd) if sd else L.get('seed', {}).get(code) or zlib.crc32(code.encode()) & 0x7FFFFFFF
        p = L[kind][code] + (" " if kind == "av" else ". ") + L[kind + "_style"]
        q = urllib.request.Request(HOST + "/prompt", data=json.dumps({"prompt": wf(p, seed, "wanggou_%s_%s" % (kind, code), SIZE[kind])}).encode(), headers={"Content-Type": "application/json"})
        pid = json.load(urllib.request.urlopen(q))["prompt_id"]
        while True:
            h = json.load(urllib.request.urlopen(HOST + "/history/" + pid)).get(pid)
            if h and h.get("status", {}).get("status_str") == "error": print("失敗", code); break
            if h and h.get("outputs"):
                im = h["outputs"]["10"]["images"][0]
                raw = urllib.request.urlopen(HOST + "/view?" + urllib.parse.urlencode({k: im[k] for k in ("filename", "subfolder", "type")})).read()
                pic = Image.open(io.BytesIO(raw)).convert("RGB").resize((OUT[kind],) * 2, Image.LANCZOS)
                if kind == "av": pic.save(path, "WEBP", quality=84, method=6)
                else:   # 貼回大圖裡自己那一格
                    n = list(L["it"]).index(code); sheet = Image.open(SHEET).convert("RGB"); sheet.paste(pic, (n % 14 * 160, n // 14 * 160)); sheet.save(SHEET, "WEBP", quality=90, method=6)
                print("完成", code, flush=True); break
            time.sleep(1)
if __name__ == "__main__": main()
