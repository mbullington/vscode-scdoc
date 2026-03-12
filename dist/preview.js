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
const scdocRenderer_1 = require("./scdocRenderer");
async function openPreviewForActiveEditor(context) {
    const editor = vscode.window.activeTextEditor;
    if (!editor)
        return;
    const panel = vscode.window.createWebviewPanel('scdocPreview', `Preview: ${editor.document.fileName.split('/').pop()}`, vscode.ViewColumn.Beside, { enableScripts: false });
    const cssUri = panel.webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'media', 'preview.css'));
    let timer;
    const render = async () => {
        const rendered = (0, scdocRenderer_1.renderScdocToHtml)(editor.document.getText())
            .replace('<head>', `<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${panel.webview.cspSource}; img-src ${panel.webview.cspSource} data:;"><link rel="stylesheet" href="${cssUri}">`);
        panel.webview.html = rendered;
    };
    const schedule = () => {
        if (timer)
            clearTimeout(timer);
        timer = setTimeout(() => { void render(); }, 100);
    };
    await render();
    const auto = vscode.workspace.getConfiguration('scdoc').get('scdoc.preview.autoUpdate', true);
    const sub = auto ? vscode.workspace.onDidChangeTextDocument((ev) => {
        if (ev.document === editor.document)
            schedule();
    }) : { dispose() { } };
    panel.onDidDispose(() => { if (timer)
        clearTimeout(timer); sub.dispose(); });
}
//# sourceMappingURL=preview.js.map