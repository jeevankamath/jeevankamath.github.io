/* Confidence web v0.5: optional account and cloud backup (Supabase Auth + Storage over plain HTTPS, no SDK).
   Off unless SQ_CONFIG.cloud.url is set AND the person signs in. Videos upload only if they switch it on.
   Paths: <user id>/progress.json and <user id>/videos/<file>. Row-level security limits each person to their own folder. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const KEY = "confidence-cloud";
  const cfg = () => (G.SQ_CONFIG && G.SQ_CONFIG.cloud) || {};
  let sess = null, refreshing;
  try { sess = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { sess = null; }
  const save = s => { sess = s; try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch (e) { /* private mode */ } };

  G.addEventListener("storage", e => {
    if (e.key !== KEY) return;
    const next = e.newValue ? JSON.parse(e.newValue) : null;
    if (next?.uid !== sess?.uid) {
      sess = null;
      if (!SQ.session.active) location.reload();
      else SQ.ui.toast("Account changed in another tab. Reload after practice.");
    } else sess = next;
  });

  async function call(path, opts) {
    const c = cfg(), o = opts || {};
    const headers = Object.assign({ apikey: c.anonKey }, o.json !== undefined ? { "Content-Type": "application/json" } : {}, o.headers || {});
    if (o.auth) headers.Authorization = `Bearer ${await token()}`;
    const r = await fetch(c.url.replace(/\/$/, "") + path, { method: o.method || (o.json !== undefined || o.body ? "POST" : "GET"), headers, body: o.json !== undefined ? JSON.stringify(o.json) : o.body });
    const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!r.ok) throw new Error((data && (data.msg || data.message || data.error_description || data.error)) || `Cloud error ${r.status}`);
    return data;
  }
  function keep(d) { save({ access: d.access_token, refresh: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, uid: d.user && d.user.id, email: d.user && d.user.email }); }
  async function token() {
    if (!sess) throw new Error("Not signed in");
    if (Date.now() < sess.exp - 60000) return sess.access;
    const prior = sess;
    if (!refreshing) refreshing = call("/auth/v1/token?grant_type=refresh_token", { json: { refresh_token: prior.refresh } })
      .then(d => { if (prior !== sess) throw new Error("Session changed"); keep(d); return sess.access; })
      .finally(() => { refreshing = null; });
    return refreshing;
  }
  const obj = p => `/storage/v1/object/${cfg().bucket}/${p}`;

  SQ.cloud = {
    get configured() { const c = cfg(); return !!(c.url && c.anonKey && (sess || G.SQ_CONFIG.loginEnabled !== false)); },
    get signedIn() { return !!sess; },
    get email() { return sess && sess.email; },
    async sendCode(email) {
      const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/, "");
      const verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
      const challenge = encode(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
      localStorage.setItem(KEY+"-verifier",verifier);
      await call("/auth/v1/otp?redirect_to="+encodeURIComponent(cfg().redirect), {
        json:{email, create_user:true, code_challenge:challenge, code_challenge_method:"s256"}
      });
    },
    async exchange(code) {
      const verifier = localStorage.getItem(KEY+"-verifier");
      if (!verifier) throw new Error("Open the link in the browser that requested it.");
      keep(await call("/auth/v1/token?grant_type=pkce",{json:{auth_code:code,code_verifier:verifier}}));
      localStorage.removeItem(KEY+"-verifier");
    },
    async deleteAccount() {
      await SQ.cloud.eraseAll();
      const ok = await call("/rest/v1/rpc/confidence_delete_account",{auth:true,json:{}});
      if (ok !== true) throw new Error("Account deletion was not confirmed.");
      save(null);
    },
    async signOut() { localStorage.removeItem(KEY+"-verifier"); try { if (sess) await call("/auth/v1/logout?scope=local", { method: "POST", auth: true }); } catch (e) { /* signed out locally anyway */ } save(null); },
    /** Upload bytes to the person's own folder, replacing what was there. */
    async put(name, body, type) {
      if (!sess) throw new Error("Not signed in");
      return call(obj(`${sess.uid}/${name}`), { method: "POST", auth: true, body, headers: { "Content-Type": type || "application/octet-stream", "x-upsert": "true" } });
    },
    async get(name) {
      if (!sess) throw new Error("Not signed in");
      const r = await fetch(cfg().url.replace(/\/$/, "") + `/storage/v1/object/authenticated/${cfg().bucket}/${sess.uid}/${name}`, { headers: { apikey: cfg().anonKey, Authorization: `Bearer ${await token()}` } });
      if (r.status === 404) return null;
      if (r.status === 400 && String((await r.json()).statusCode) === "404") return null;
      if (!r.ok) throw new Error(`Cloud error ${r.status}`);
      return r;
    },
    async list(prefix, offset = 0) {
      return call(`/storage/v1/object/list/${cfg().bucket}`, { auth: true, json: { prefix: `${sess.uid}/${prefix || ""}`, limit: 100, offset } });
    },
    backupProgress: state => SQ.cloud.put("progress.json", JSON.stringify(Object.assign({ app: "Confidence", saved: new Date().toISOString() }, state)), "application/json"),
    async restoreProgress() { const r = await SQ.cloud.get("progress.json"); return r ? r.json() : null; },
    uploadVideo: (name, blob) => SQ.cloud.put(`videos/${name}`, blob, blob.type.split(";")[0] || "video/webm"),
    async eraseAll() {
      const names = [];
      for (const pre of ["", "videos/"]) {
        for (let offset = 0; ; offset += 100) {
          const items = await SQ.cloud.list(pre,offset);
          for (const i of items) if (i.id) names.push(`${sess.uid}/${pre}${i.name}`);
          if (items.length < 100) break;
        }
      }
      for (let i=0; i<names.length; i+=100) {
        await call(`/storage/v1/object/${cfg().bucket}`, {method:"DELETE",auth:true,json:{prefixes:names.slice(i,i+100)}});
      }
      return names.length;
    }
  };
})(globalThis);
