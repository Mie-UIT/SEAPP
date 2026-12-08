import test from "node:test";
import assert from "node:assert/strict";
import {
  TIMER_PRESETS,
  formatTime,
  createCookingTimer,
  triggerVibration,
  playAlarmSound,
  sendTimerNotification,
  unlockAlarmAudio,
  triggerCookingAlarm,
} from "./timerService.js";

test("1. Kiểm tra TIMER_PRESETS cho các hoạt động nấu ăn phổ biến", () => {
  assert.ok(
    TIMER_PRESETS.EGG_SOFT,
    "Phải có preset luộc trứng lòng đào 6 phút",
  );
  assert.equal(TIMER_PRESETS.EGG_SOFT.seconds, 360);
  assert.equal(TIMER_PRESETS.EGG_SOFT.minutes, 6);

  assert.ok(TIMER_PRESETS.BRAISE_MEAT, "Phải có preset kho thịt cá 20 phút");
  assert.equal(TIMER_PRESETS.BRAISE_MEAT.seconds, 1200);

  assert.ok(TIMER_PRESETS.BLANCH_VEG, "Phải có preset chần rau 2 phút");
  assert.equal(TIMER_PRESETS.BLANCH_VEG.seconds, 120);
});

test("2. Kiểm tra hàm formatTime đổi giây sang chuỗi MM:SS", () => {
  assert.equal(formatTime(360), "06:00");
  assert.equal(formatTime(480), "08:00");
  assert.equal(formatTime(75), "01:15");
  assert.equal(formatTime(9), "00:09");
  assert.equal(formatTime(0), "00:00");
  assert.equal(formatTime(-10), "00:00");
});

test("3. Kiểm tra vòng đời của createCookingTimer (State, Start, Pause, Resume, Reset)", () => {
  const timer = createCookingTimer(10);
  let state = timer.getState();
  assert.equal(state.totalSeconds, 10);
  assert.equal(state.remainingSeconds, 10);
  assert.equal(state.formattedTime, "00:10");
  assert.equal(state.isRunning, false);
  assert.equal(state.isPaused, false);

  // Reset sang 20 giây
  timer.reset(20);
  state = timer.getState();
  assert.equal(state.totalSeconds, 20);
  assert.equal(state.remainingSeconds, 20);
  assert.equal(state.formattedTime, "00:20");

  // Pause khi chưa chạy không làm đổi state
  timer.pause();
  assert.equal(timer.getState().isPaused, false);

  timer.stop();
});

test("4. Kiểm tra an toàn môi trường không có UI/Browser (Node.js test runtime)", async () => {
  // Rung không crash trong Node
  const vibRes = triggerVibration();
  assert.equal(typeof vibRes, "boolean");

  // Chuông Web Audio không crash trong Node
  const soundRes = playAlarmSound();
  assert.equal(typeof soundRes, "boolean");

  // Notification không crash trong Node
  const notifRes = sendTimerNotification();
  assert.equal(typeof notifRes, "boolean");

  const unlockRes = await unlockAlarmAudio();
  assert.equal(typeof unlockRes, "boolean");

  assert.doesNotThrow(() => triggerCookingAlarm("Trứng"));
});

test("5. Đồng hồ đếm ngược bám sát thời gian thực Date.now() khi bị ngưng nhịp (throttle)", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setInterval"] });

  let finished = false;
  const timer = createCookingTimer(10, {
    onFinish: () => {
      finished = true;
    },
  });

  timer.start();
  // Giả lập trình duyệt bị ngủ đông 6 giây rồi mới đánh thức 1 nhịp setInterval
  t.mock.timers.setTime(Date.now() + 6000);
  t.mock.timers.tick(1000);

  assert.equal(timer.getState().remainingSeconds, 3); // 10 - (6 + 1) = 3s
  assert.equal(finished, false);

  // Giả lập trôi thêm 5 giây -> tự hoàn tất
  t.mock.timers.setTime(Date.now() + 5000);
  t.mock.timers.tick(1000);
  assert.equal(timer.getState().remainingSeconds, 0);
  assert.equal(finished, true);

  timer.stop();
});
