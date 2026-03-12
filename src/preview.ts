import * as vscode from 'vscode';
import { renderScdocToHtml } from './scdocRenderer';

export async function openPreviewForActiveEditor(context: vscode.ExtensionContext) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const panel = vscode.window.createWebviewPanel(
    'scdocPreview',
    `Preview: ${editor.document.fileName.split('/').pop()}`,
    vscode.ViewColumn.Beside,
    { enableScripts: false }
  );
  const cssUri = panel.webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'media', 'preview.css'));
  let timer: NodeJS.Timeout | undefined;
  const render = async () => {
    const rendered = renderScdocToHtml(editor.document.getText())
      .replace('<head>', `<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${panel.webview.cspSource}; img-src ${panel.webview.cspSource} data:;"><link rel="stylesheet" href="${cssUri}">`);
    panel.webview.html = rendered;
  };
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { void render(); }, 100);
  };
  await render();
  const auto = vscode.workspace.getConfiguration('scdoc').get<boolean>('scdoc.preview.autoUpdate', true);
  const sub = auto ? vscode.workspace.onDidChangeTextDocument((ev) => {
    if (ev.document === editor.document) schedule();
  }) : { dispose() {} };
  panel.onDidDispose(() => { if (timer) clearTimeout(timer); sub.dispose(); });
}
