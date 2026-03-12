import * as vscode from 'vscode';
import { openPreviewForActiveEditor } from './preview';
export function activate(context: vscode.ExtensionContext) { context.subscriptions.push(vscode.commands.registerCommand('scdoc.openPreview', async () => { await openPreviewForActiveEditor(context); })); }
export function deactivate() {}
