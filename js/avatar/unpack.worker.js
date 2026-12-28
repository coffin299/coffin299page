// 分割されたデータを取得し、Worker内で元の並びに戻す。

self.onmessage = async (event) => {
    const { base, parts, a, b } = event.data;
    try {
        // 2つに分けた断片から鍵を組み立てる
        const raw = new Uint8Array(a.length);
        for (let i = 0; i < a.length; i++) {
            raw[i] = a[i] ^ b[i];
        }
        const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
        raw.fill(0);
        const total = parts.reduce((sum, part) => sum + part[1], 0);
        let loaded = 0;
        const pieces = await Promise.all(parts.map(async ([file]) => {
            const response = await fetch(base + file);
            // 取得失敗は呼び出し元へ伝える
            if (!response.ok) {
                throw new Error("fetch " + response.status);
            }
            const reader = response.body.getReader();
            const blocks = [];
            let size = 0;
            for (;;) {
                const { done, value } = await reader.read();
                if (done) {
                    break;
                }
                blocks.push(value);
                size += value.length;
                loaded += value.length;
                // 進捗をメインスレッドへ通知する
                self.postMessage({ progress: loaded / total });
            }
            const bytes = new Uint8Array(size);
            let offset = 0;
            for (const block of blocks) {
                bytes.set(block, offset);
                offset += block.length;
            }
            // 先頭12バイトがIV、残りが暗号文
            return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)));
        }));
        const length = pieces.reduce((sum, piece) => sum + piece.length, 0);
        const joined = new Uint8Array(length);
        let offset = 0;
        for (const piece of pieces) {
            joined.set(piece, offset);
            offset += piece.length;
        }
        self.postMessage({ data: joined.buffer }, [joined.buffer]);
    } catch (error) {
        self.postMessage({ error: String(error && error.message ? error.message : error) });
    }
};
