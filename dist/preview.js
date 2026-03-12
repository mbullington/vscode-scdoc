"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.openPreviewForActiveEditor = openPreviewForActiveEditor;
const vscode = __importStar(require("vscode"));
const node_child_process_1 = require("node:child_process");
function run(bin, args, input) { return new Promise((resolve, reject) => { const child = (0, node_child_process_1.execFile)(bin, args, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => err ? reject(Object.assign(err, { stdout, stderr })) : resolve({ stdout, stderr })); if (child.stdin) {
    child.stdin.write(input);
    child.stdin.end();
} }); }
function escapeHtml(text) { return text.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch])); }
async function renderToHtml(source) { const cfg = vscode.workspace.getConfiguration('scdoc'); const scdocPath = cfg.get('scdoc.path', 'scdoc'); const htmlRenderer = cfg.get('scdoc.htmlRenderer', 'auto'); let roff = ''; try {
    roff = (await run(scdocPath, [], source)).stdout;
}
catch (err) {
    return `<pre class="error">Failed to run scdoc.\n\n${escapeHtml(String(err?.stderr || err?.message || err))}</pre>`;
} const renderers = htmlRenderer === 'auto' ? ['mandoc', 'groff'] : [htmlRenderer]; for (const renderer of renderers) {
    try {
        if (renderer === 'mandoc')
            return (await run('mandoc', ['-T', 'html'], roff)).stdout;
        if (renderer === 'groff')
            return (await run('groff', ['-mandoc', '-T', 'html'], roff)).stdout;
    }
    catch { }
} return `<pre>${escapeHtml(roff)}</pre><p class="notice">Install mandoc or groff for HTML preview.</p>`; }
async function openPreviewForActiveEditor(context) { const editor = vscode.window.activeTextEditor; if (!editor)
    return; const panel = vscode.window.createWebviewPanel('scdocPreview', `Preview: ${editor.document.fileName.split('/').pop()}`, vscode.ViewColumn.Beside, { enableScripts: false }); const cssUri = panel.webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'media', 'preview.css')); let timer; const render = async () => { const html = await renderToHtml(editor.document.getText()); panel.webview.html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${panel.webview.cspSource}; img-src ${panel.webview.cspSource} data:;"><link rel="stylesheet" href="${cssUri}"></head><body>${html}</body></html>`; }; const schedule = () => { if (timer)
    clearTimeout(timer); timer = setTimeout(() => { void render(); }, 150); }; await render(); const auto = vscode.workspace.getConfiguration('scdoc').get('scdoc.preview.autoUpdate', true); const sub = auto ? vscode.workspace.onDidChangeTextDocument((ev) => { if (ev.document === editor.document)
    schedule(); }) : { dispose() { } }; panel.onDidDispose(() => { if (timer)
    clearTimeout(timer); sub.dispose(); }); }
//# sourceMappingURL=preview.js.map