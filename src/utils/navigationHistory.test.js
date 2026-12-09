import test from 'node:test';
import assert from 'node:assert/strict';
import { createNavigationController } from './navigationHistory.js';

function createMockHistory() {
  const stack = [{ state: null }];
  let index = 0;
  let onPop = null;

  return {
    get state() {
      return stack[index].state;
    },
    get length() {
      return stack.length;
    },
    setPopListener(fn) {
      onPop = fn;
    },
    replaceState(state) {
      stack[index] = { state };
    },
    pushState(state) {
      stack.splice(index + 1);
      stack.push({ state });
      index = stack.length - 1;
    },
    back() {
      if (index > 0) {
        index -= 1;
        if (onPop) onPop({ state: stack[index].state });
      }
    }
  };
}

test('1. Điều hướng sang màn hình khác và ấn Back quay về đúng màn hình trước đó', () => {
  const mockHistory = createMockHistory();
  const shown = [];
  const nav = createNavigationController({
    initialScreen: 'dashboard-screen',
    historyObj: mockHistory,
    onShowScreen: (screenId, opts) => {
      shown.push({ screenId, opts });
      nav.navigateTo(screenId, opts);
    }
  });
  mockHistory.setPopListener(e => nav.handlePopState(e));

  nav.init();
  assert.equal(nav.getCurrentScreen(), 'dashboard-screen');
  assert.equal(mockHistory.length, 1);

  nav.navigateTo('meal-plan-screen');
  nav.navigateTo('recipe-detail-screen');
  assert.equal(nav.getCurrentScreen(), 'recipe-detail-screen');
  assert.equal(mockHistory.length, 3);

  mockHistory.back();
  assert.equal(nav.getCurrentScreen(), 'meal-plan-screen');
  assert.deepEqual(shown.at(-1), { screenId: 'meal-plan-screen', opts: { fromPopState: true } });

  mockHistory.back();
  assert.equal(nav.getCurrentScreen(), 'dashboard-screen');
});

test('2. Không push trùng lịch sử khi chuyển lại cùng màn hình hiện tại', () => {
  const mockHistory = createMockHistory();
  const nav = createNavigationController({
    initialScreen: 'dashboard-screen',
    historyObj: mockHistory
  });
  nav.init();
  nav.navigateTo('dashboard-screen');
  assert.equal(mockHistory.length, 1);
});

test('3. Ấn Back khi đang mở modal sẽ đóng modal trước, giữ nguyên màn hình hiện tại', () => {
  const mockHistory = createMockHistory();
  let modalOpen = false;
  let screenChangedOnBack = false;
  const nav = createNavigationController({
    initialScreen: 'dashboard-screen',
    historyObj: mockHistory,
    hasOpenModal: () => modalOpen,
    closeOpenModals: () => {
      modalOpen = false;
    },
    onShowScreen: () => {
      screenChangedOnBack = true;
    }
  });
  mockHistory.setPopListener(e => nav.handlePopState(e));

  nav.init();
  nav.navigateTo('recipes-screen');
  modalOpen = true;
  nav.notifyModalOpened();
  assert.equal(mockHistory.state.modal, true);

  mockHistory.back();
  assert.equal(modalOpen, false);
  assert.equal(screenChangedOnBack, false);
  assert.equal(nav.getCurrentScreen(), 'recipes-screen');
});

