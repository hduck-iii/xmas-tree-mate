// 따로 떠 있는 설정 창 (트리 창과 별개로 움직임)
import { createMockApi } from './mock-api.js';
import { initPanel } from './panel.js';
import { initWorkPanel } from './work-panel.js';

const api = window.treeApi || createMockApi();
document.documentElement.dataset.platform = api.platform === 'darwin' ? 'mac' : 'win';
initPanel(api);
initWorkPanel(api);
