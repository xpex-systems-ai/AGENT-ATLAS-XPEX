"""Read-only proof of the XPeX public Hugging Face Space. No token or inference."""
import json
import urllib.request

SPACE = "Jrsmidia/xpex-data-quality-lab"
URL = "https://huggingface.co/api/spaces/" + SPACE

def main():
    request = urllib.request.Request(URL, headers={"Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=10) as response:
        if response.geturl() != URL:
            raise RuntimeError("Unexpected API redirect")
        payload = response.read(262145)
    if len(payload) > 262144:
        raise RuntimeError("API response exceeds limit")
    data = json.loads(payload)
    if data.get("id") != SPACE or data.get("private") is not False or data.get("sdk") != "static":
        raise RuntimeError("Space identity, visibility or SDK mismatch")
    runtime = data.get("runtime") or {}
    print(json.dumps({"id": data["id"], "public": True, "sdk": data["sdk"],
                      "revision": data.get("sha"), "stage": runtime.get("stage")}, indent=2))

if __name__ == "__main__":
    main()
