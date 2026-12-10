import { RECIPE_I18N_MAP } from '../data/recipeInstructionsI18n.js';

const LANG_STORAGE_KEY = 'miaucook_language';
export const SUPPORTED_LANGUAGES = ['vi', 'en', 'ja'];

const originalTextMap = new WeakMap();
const originalAttrMap = new WeakMap();
let i18nObserver = null;
let isApplyingI18n = false;

const DICT = {
  vi: {
    app_title: 'MiauCook - Bếp nhà · Ăn ngon, bớt lãng phí',
    app_subtitle: 'BẾP NHÀ · ĂN NGON, BỚT LÃNG PHÍ',
    nav_fridge: 'Tủ lạnh',
    nav_recipes: 'Món ăn',
    nav_plan: 'Thực đơn',
    nav_shopping: 'Đi chợ',
    nav_summary: 'Tổng kết',
    settings_title: 'Cài đặt ứng dụng',
    settings_lang: 'Ngôn ngữ hiển thị',
    settings_music: 'Nhạc nền & Âm thanh',
    settings_bgm_on: 'Bật nhạc nền',
    settings_sfx_on: 'Âm thanh khi ấn',
    settings_bgm_url: 'Link YouTube / ID bài nhạc',
    settings_bgm_apply: 'Đổi bài',
    settings_bgm_vol: 'Âm lượng nhạc nền',
    settings_notif: 'Thông báo & Lời nhắn',
    settings_notif_on: 'Bật nhắc nhở hạn dùng',
    settings_notif_days: 'Báo trước (ngày)',
    settings_notif_hour: 'Giờ (0-23)',
    settings_notif_min: 'Phút (0-59)',
    settings_notif_days_label: 'Nhắc trước hạn',
    notif_day_0: 'Đúng ngày',
    notif_day_1: '1 ngày',
    notif_day_2: '2 ngày',
    notif_day_3: '3 ngày',
    notif_day_5: '5 ngày',
    settings_notif_time_label: 'Nhắc theo nhịp sinh hoạt',
    notif_rhythm_morning: 'Đi chợ sáng',
    notif_rhythm_noon: 'Chuẩn bị trưa',
    notif_rhythm_evening: 'Nấu tối',
    notif_rhythm_custom: 'Tùy chỉnh',
    settings_notif_title: 'Tiêu đề thông báo',
    settings_notif_msg: 'Lời nhắn tùy chỉnh (dùng {name})',
    settings_notif_test: 'Gửi thử thông báo',
    settings_install_title: 'Cài đặt lên điện thoại',
    settings_install_btn: 'Cài đặt MiauCook về máy',
    weather_perm_title: 'Cập nhật thời tiết nơi bạn ở?',
    weather_perm_desc: 'Cho phép MiauCook truy cập vị trí để lấy đúng nhiệt độ trong ngày và gợi ý món ăn phù hợp nhất.',
    weather_perm_later: 'Để sau',
    weather_perm_allow: 'Cho phép',
    welcome_name_title: 'Bạn muốn được gọi là gì?',
    welcome_name_desc: 'Mèo Méo sẽ xưng hô thật thân thiện và lưu tên vào hồ sơ của bạn nhé!',
    welcome_name_next: 'Tiếp tục',
    cook_popup_tag: 'CHẾ ĐỘ NẤU ĂN',
    cook_timer_drag_hint: 'Kéo vòng tròn để điều chỉnh thời gian',
    cook_timer_manual_label: 'Hoặc nhập phút:',
    cook_timer_apply: 'Đặt',
    cook_alarm_stop: 'Tắt thông báo',
    custom_recipe_add_btn: '+ Món của tôi',
    custom_recipe_modal_title: 'Thêm món của tôi',
    settings_save: 'Lưu cài đặt'
  },
  en: {
    app_title: 'MiauCook - Home Kitchen · Eat Well, Waste Less',
    app_subtitle: 'HOME KITCHEN · EAT WELL, WASTE LESS',
    nav_fridge: 'Fridge',
    nav_recipes: 'Recipes',
    nav_plan: 'Meal Plan',
    nav_shopping: 'Shopping',
    nav_summary: 'Summary',
    settings_title: 'App Settings',
    settings_lang: 'Display Language',
    settings_music: 'Background Music & Sound',
    settings_bgm_on: 'Background music',
    settings_sfx_on: 'Tap sound effects',
    settings_bgm_url: 'YouTube Link / Video ID',
    settings_bgm_apply: 'Apply',
    settings_bgm_vol: 'Music volume',
    settings_notif: 'Notifications & Custom Message',
    settings_notif_on: 'Enable expiry reminders',
    settings_notif_days: 'Days before',
    settings_notif_hour: 'Hour (0-23)',
    settings_notif_min: 'Minute (0-59)',
    settings_notif_days_label: 'Remind before expiry',
    notif_day_0: 'Same day',
    notif_day_1: '1 day',
    notif_day_2: '2 days',
    notif_day_3: '3 days',
    notif_day_5: '5 days',
    settings_notif_time_label: 'Daily reminder rhythm',
    notif_rhythm_morning: 'Morning shop',
    notif_rhythm_noon: 'Lunch prep',
    notif_rhythm_evening: 'Dinner cook',
    notif_rhythm_custom: 'Custom',
    settings_notif_title: 'Notification title',
    settings_notif_msg: 'Custom message (use {name})',
    settings_notif_test: 'Test notification',
    settings_install_title: 'Install on Phone',
    settings_install_btn: 'Install MiauCook App',
    weather_perm_title: 'Update local weather?',
    weather_perm_desc: 'Allow MiauCook to access your location to show accurate daily temperature and suggest dishes for your weather.',
    weather_perm_later: 'Later',
    weather_perm_allow: 'Allow',
    welcome_name_title: 'What would you like to be called?',
    welcome_name_desc: 'MiauCook will greet you warmly and save your name to your profile!',
    welcome_name_next: 'Continue',
    cook_popup_tag: 'COOKING MODE',
    cook_timer_drag_hint: 'Drag ring to adjust time',
    cook_timer_manual_label: 'Or enter min:',
    cook_timer_apply: 'Set',
    cook_alarm_stop: 'Dismiss notification',
    custom_recipe_add_btn: '+ My Dish',
    custom_recipe_modal_title: 'Add My Dish',
    settings_save: 'Save settings'
  },
  ja: {
    app_title: 'MiauCook - おうちキッチン・おいしく、ロスなく',
    app_subtitle: 'おうちキッチン・おいしく、ロスなく',
    nav_fridge: '冷蔵庫',
    nav_recipes: 'レシピ',
    nav_plan: '献立',
    nav_shopping: '買い物',
    nav_summary: 'まとめ',
    settings_title: 'アプリ設定',
    settings_lang: '表示言語',
    settings_music: 'BGM・効果音',
    settings_bgm_on: 'BGMを再生',
    settings_sfx_on: 'タップ効果音',
    settings_bgm_url: 'YouTubeリンク / 動画ID',
    settings_bgm_apply: '変更',
    settings_bgm_vol: 'BGM音量',
    settings_notif: '通知・カスタムメッセージ',
    settings_notif_on: '期限通知を有効にする',
    settings_notif_days: '何日前に通知',
    settings_notif_hour: '時 (0-23)',
    settings_notif_min: '分 (0-59)',
    settings_notif_days_label: '期限前の通知タイミング',
    notif_day_0: '当日',
    notif_day_1: '1日前',
    notif_day_2: '2日前',
    notif_day_3: '3日前',
    notif_day_5: '5日前',
    settings_notif_time_label: '生活リズムで通知時刻を選択',
    notif_rhythm_morning: '朝の買い物',
    notif_rhythm_noon: '昼の準備',
    notif_rhythm_evening: '夕食づくり',
    notif_rhythm_custom: 'カスタム',
    settings_notif_title: '通知タイトル',
    settings_notif_msg: 'カスタムメッセージ ({name}で食材名)',
    settings_notif_test: 'テスト通知を送る',
    settings_install_title: 'スマホにインストール',
    settings_install_btn: 'MiauCook をインストール',
    weather_perm_title: '現在地の天気を更新しますか？',
    weather_perm_desc: '位置情報の利用を許可すると、現在地の気温に合わせた正確な献立をおすすめできます。',
    weather_perm_later: 'あとで',
    weather_perm_allow: '許可する',
    welcome_name_title: 'お名前を教えてください',
    welcome_name_desc: 'プロフィールに保存して、ミャウクックが親しみを込めて呼びかけます！',
    welcome_name_next: '次へ',
    cook_popup_tag: 'クッキングモード',
    cook_timer_drag_hint: '円をドラッグして時間を調整',
    cook_timer_manual_label: '手入力（分）:',
    cook_timer_apply: '設定',
    cook_alarm_stop: '通知を止める',
    custom_recipe_add_btn: '+ 自分の料理',
    custom_recipe_modal_title: 'マイレシピを追加',
    settings_save: '設定を保存'
  }
};

// Ánh xạ cụm từ chính xác (tiếng Việt gốc -> en / ja)
const PHRASES = {


  '~0đ': {
    en: '~0 VND',
    ja: '約0ベトナムドン'
  },
  'Ăn kèm: Gạo tẻ (150 g/người · cơm tính cứng 200 kcal)': {
    en: 'Side dish: Plain rice (150 g/person · cooked as firm rice 200 kcal)',
    ja: '付け合わせ：うるち米（150 g/人 · 硬め炊きご飯 200 kcal）'
  },
  'đ': {
    en: 'VND',
    ja: 'ベトナムドン'
  },
  'Chúc bạn ăn ngon miệng!': {
    en: 'Enjoy your meal!',
    ja: '召し上がれ！'
  },
  'Scheduled 1 local reminders (chưa cấu hình VAPID Push).': {
    en: 'Scheduled 1 local reminders (VAPID Push not configured).',
    ja: '1件のローカルリマインダーを設定しました（VAPID Push未設定）。'
  },
  'Nhạc nền: Đang tắt (bấm để bật)': {
    en: 'Background music: Off (click to turn on)',
    ja: 'BGM：オフ（クリックしてオン）'
  },
  'Hồ sơ dinh dưỡng': {
    en: 'Nutrition profile',
    ja: '栄養プロフィール'
  },
  'Ảnh đại diện': {
    en: 'Avatar',
    ja: 'アバター'
  },
  'Mèo Méo': {
    en: 'Mèo Méo',
    ja: 'ミャオ'
  },
  'Kéo để chỉnh số phút': {
    en: 'Drag to adjust minutes',
    ja: 'ドラッグして分数を調整'
  },
  'Piano Thư Giãn': {
    en: 'Relaxing Piano',
    ja: 'リラックスピアノ'
  },
  'Khát vọng 20 - UIT': {
    en: 'Khat Vong 20 - UIT',
    ja: '志20 - UIT'
  },
  'Khát vọng 20 - UIT': {
    en: 'Khat Vong 20 - UIT',
    ja: '志20 - UIT'
  },
  'Nguyên liệu còn thiếu': {
    en: 'Missing ingredients',
    ja: '不足している食材'
  },
  'Lưu món yêu thích': {
    en: 'Save to favorites',
    ja: 'お気に入りに追加'
  },
  'Khóa món': {
    en: 'Lock dish',
    ja: '料理を固定'
  },
  'Đã khóa': {
    en: 'Locked',
    ja: '固定中'
  },
  'Đã đủ': {
    en: 'All set',
    ja: '在庫十分'
  },

  // Danh mục nhóm nguyên liệu trong dropdown gợi ý
  'Thịt': {
    en: 'Meat',
    ja: '肉類'
  },
  'Rau củ': {
    en: 'Vegetables',
    ja: '野菜'
  },
  'Hải sản': {
    en: 'Seafood',
    ja: '魚介類'
  },
  'Trứng': {
    en: 'Eggs',
    ja: '卵類'
  },
  'Khác': {
    en: 'Other',
    ja: 'その他'
  },

  // Đơn vị Hộp (đồ ăn thừa / sản phẩm đã nấu chín) & Con
  'Hộp': {
    en: 'Box',
    ja: 'パック・容器'
  },
  'Con': {
    en: 'Piece',
    ja: '匹'
  },

  // Chuyển sang dạng "Chỉ thông báo hạn sử dụng"
  'Đây là đồ ăn thừa (chỉ cảnh báo hạn dùng)': {
    en: 'Expiry notification only',
    ja: '消費期限の通知のみ'
  },
  'Chỉ thông báo hạn sử dụng': {
    en: 'Expiry notification only',
    ja: '消費期限の通知のみ'
  },

  // Nhạc nền & Tài khoản
  'Nhạc nền: Đang bật (bấm để tắt)': {
    en: 'Music: On (tap to turn off)',
    ja: 'BGM：オン（タップでオフ）'
  },
  'Nhạc nền: Đang tắt (bấm để bật)': {
    en: 'Music: Off (tap to turn on)',
    ja: 'BGM：オフ（タップでオン）'
  },
  'Bật hoặc tắt nhạc nền': {
    en: 'Toggle background music',
    ja: 'BGMのオン・オフを切り替え'
  },
  'Đăng nhập / Đồng bộ': {
    en: 'Sign in / Sync',
    ja: 'ログイン / 同期'
  },
  'Tài khoản và đồng bộ': {
    en: 'Account and sync',
    ja: 'アカウントと同期'
  },
  'Bấm để nghe Mèo Méo nói chuyện': {
    en: 'Tap to hear Meo Meo talk',
    ja: 'タップしてミャオくんの話を聞く'
  },
  'Meo~ Chào bạn!': {
    en: 'Meow~ Hello!',
    ja: 'ミャオ〜 こんにちは！'
  },

  // Lọc tủ lạnh & hiển thị
  'Lọc nguyên liệu hết hạn': {
    en: 'Filter expired ingredients',
    ja: '期限切れ食材で絞り込み'
  },
  'Lọc nguyên liệu sắp hết hạn': {
    en: 'Filter expiring soon ingredients',
    ja: 'まもなく期限の食材で絞り込み'
  },
  'Lọc nguyên liệu dùng sớm': {
    en: 'Filter use-early ingredients',
    ja: 'お早めに使う食材で絞り込み'
  },
  'Lọc nguyên liệu còn lâu': {
    en: 'Filter fresh ingredients',
    ja: '新鮮な食材で絞り込み'
  },
  'Bấm để bỏ lọc': {
    en: 'Tap to clear filter',
    ja: 'タップして絞り込みを解除'
  },
  'Đổi kiểu hiển thị': {
    en: 'Toggle view mode',
    ja: '表示モードを切り替え'
  },

  // Form thêm / sửa nguyên liệu
  'Mở danh sách nguyên liệu': {
    en: 'Open ingredient list',
    ja: '食材リストを開く'
  },
  'Tăng số lượng': {
    en: 'Increase quantity',
    ja: '数量を増やす'
  },
  'Giảm số lượng': {
    en: 'Decrease quantity',
    ja: '数量を減らす'
  },
  'Chọn đơn vị': {
    en: 'Select unit',
    ja: '単位を選択'
  },

  // Form tạo món ăn của tôi & Timer
  'Tên món ăn': {
    en: 'Dish name',
    ja: '料理名'
  },
  'Loại món': {
    en: 'Dish type',
    ja: '料理の種類'
  },
  'Phút nấu': {
    en: 'Cook time (min)',
    ja: '調理時間（分）'
  },
  'Nguyên liệu cần': {
    en: 'Required ingredients',
    ja: '必要な食材'
  },
  '+ Thêm nguyên liệu': {
    en: '+ Add ingredient',
    ja: '+ 食材を追加'
  },
  'Instructions (mỗi dòng 1 bước)': {
    en: 'Instructions (1 step per line)',
    ja: '作り方（1行に1ステップ）'
  },
  'Lưu món của tôi': {
    en: 'Save my dish',
    ja: 'マイレシピを保存'
  },
  'Bắt đầu': {
    en: 'Start',
    ja: '開始'
  },
  'Đặt lại': {
    en: 'Reset',
    ja: 'リセット'
  },

  // Công thức & Tổng kết KPI
  'Xem tất cả công thức': {
    en: 'View all recipes',
    ja: 'すべてのレシピを見る'
  },
  'Xem cách tính tỷ lệ không lãng phí': {
    en: 'View zero-waste rate formula',
    ja: 'フードロス削減率の計算方法を見る'
  },
  'Giải thích cách tính tỷ lệ không lãng phí': {
    en: 'Explain how zero-waste rate is calculated',
    ja: 'フードロス削減率の計算方法を説明'
  },
  'Xem giải thích': {
    en: 'View explanation',
    ja: '説明を見る'
  },
  'Giải thích cách ước tính tiền tiết kiệm': {
    en: 'Explain how money saved is estimated',
    ja: '節約額の推定方法を説明'
  },

  // Hồ sơ & Tài khoản
  'Quay lại': {
    en: 'Back',
    ja: '戻る'
  },
  'Tên của bạn': {
    en: 'Your name',
    ja: 'お名前'
  },
  'Bấm để đổi ảnh đại diện': {
    en: 'Tap to change avatar',
    ja: 'タップしてアバターを変更'
  },
  'Ví dụ: 28': {
    en: 'e.g. 28',
    ja: '例：28'
  },
  'Ví dụ: 165cm': {
    en: 'e.g. 165cm',
    ja: '例：165cm'
  },
  'Ví dụ: 60kg': {
    en: 'e.g. 60kg',
    ja: '例：60kg'
  },
  'Giảm số người bữa sáng': {
    en: 'Decrease breakfast servings',
    ja: '朝食の人数を減らす'
  },
  'Tăng số người bữa sáng': {
    en: 'Increase breakfast servings',
    ja: '朝食の人数を増やす'
  },
  'Giảm số người bữa trưa': {
    en: 'Decrease lunch servings',
    ja: '昼食の人数を減らす'
  },
  'Tăng số người bữa trưa': {
    en: 'Increase lunch servings',
    ja: '昼食の人数を増やす'
  },
  'Giảm số người bữa tối': {
    en: 'Decrease dinner servings',
    ja: '夕食の人数を減らす'
  },
  'Tăng số người bữa tối': {
    en: 'Increase dinner servings',
    ja: '夕食の人数を増やす'
  },
  'Ví dụ: Minh Anh': {
    en: 'e.g. Minh Anh',
    ja: '例：ミン・アイン'
  },

  // PWA & Hạn dùng
  'MiauCook trên màn hình chính': {
    en: 'MiauCook on Home Screen',
    ja: 'ホーム画面にMiauCookを追加'
  },
  'Mở nhanh hơn & dùng được cả khi offline': {
    en: 'Faster launch & works offline',
    ja: 'すばやく起動＆オフラインでも利用可能'
  },
  'Cài đặt': {
    en: 'Install',
    ja: 'インストール'
  },
  'Chọn ngày (tự tính nếu để trống)': {
    en: 'Select date (auto-calculated if blank)',
    ja: '日付を選択（空欄なら自動計算）'
  },
  'Để trống để tự tính theo hạn bảo quản chuẩn': {
    en: 'Leave blank to auto-calculate from standard shelf life',
    ja: '空欄にすると標準の保存期限から自動計算します'
  },
  'Cập nhật để không bỏ lỡ độ tươi ngon': {
    en: 'Update so you do not miss peak freshness',
    ja: '新鮮さを逃さないよう更新しましょう'
  },
  'Chọn ngày': {
    en: 'Select date',
    ja: '日付を選択'
  },

  // Bữa ăn & Gợi ý
  'Dành cho bữa sáng nay': {
    en: 'For this morning\'s breakfast',
    ja: '今朝の朝食向け'
  },
  'Dành cho bữa trưa nay': {
    en: 'For today\'s lunch',
    ja: '今日の昼食向け'
  },
  'Dành cho bữa tối nay': {
    en: 'For tonight\'s dinner',
    ja: '今夜の夕食向け'
  },
  'Gợi ý bữa sáng': {
    en: 'Breakfast ideas',
    ja: '朝食のおすすめ'
  },
  'Gợi ý bữa trưa': {
    en: 'Lunch ideas',
    ja: '昼食のおすすめ'
  },
  'Gợi ý bữa tối': {
    en: 'Dinner ideas',
    ja: '夕食のおすすめ'
  },
  'Chưa có món phù hợp. Hãy thêm nguyên liệu vào tủ lạnh để nhận gợi ý nhé.': {
    en: 'No matching dishes yet. Add ingredients to your fridge to get suggestions.',
    ja: '合う料理がまだありません。冷蔵庫に食材を追加して提案を受け取りましょう。'
  },
  'Chọn một món thay thế': {
    en: 'Choose a replacement dish',
    ja: '代替メニューを選択'
  },
  'Cách tính tỷ lệ không lãng phí:': {
    en: 'How the zero-waste rate is calculated:',
    ja: 'フードロス削減率の計算方法：'
  },
  'Lấy tổng phần/giá trị nguyên liệu bạn đã dùng trước hạn chia cho tổng giá trị các lô đến hạn trong tuần (nếu có lô thiếu giá thì tính đều mỗi lô bằng nhau). Đạt từ': {
    en: 'Divide the total portion/value of ingredients you used before expiry by the total value of batches expiring this week (equal weight if a batch has no price). Reaching',
    ja: '期限前に使い切った食材の分量・金額の合計を、今週期限を迎えるロットの合計金額で割ります（価格未設定のロットは均等に按分）。未丸め数値で'
  },
  'trở lên (tính trên số chưa làm tròn) được tính là': {
    en: 'or higher (unrounded) counts as',
    ja: '以上になると'
  },
  'Chào mừng bạn đến với MiauCook! Hãy cập nhật thông tin cá nhân và số người ăn mỗi bữa (chỉ hỏi 1 lần đầu, sau này có thể đổi bất cứ lúc nào).': {
    en: 'Welcome to MiauCook! Set up your profile and default servings per meal (asked once at first, changeable anytime).',
    ja: 'MiauCookへようこそ！プロフィールと1食あたりの人数を設定してください（初回のみ表示・いつでも変更可能）。'
  },
  'Vừa cập nhật': {
    en: 'Just updated',
    ja: 'たった今更新'
  },
  'Tên hiển thị': {
    en: 'Display name',
    ja: '表示名'
  },
  'Nhập lại mật khẩu': {
    en: 'Confirm password',
    ja: 'パスワードを再入力'
  },
  'Chọn ảnh đại diện': {
    en: 'Choose avatar',
    ja: 'アバターを選択'
  },
  'Chọn một biểu tượng mặc định của MiauCook': {
    en: 'Choose a default MiauCook icon',
    ja: 'MiauCookのデフォルトアイコンを選択'
  },
  'Đang xác định vị trí GPS...': {
    en: 'Detecting your GPS location...',
    ja: 'GPS位置情報を取得中...'
  },
  'Đang xác định vị trí GPS của bạn...': {
    en: 'Detecting your GPS location...',
    ja: 'GPS位置情報を取得中...'
  },
  'Đến giờ Bữa ăn rồi!': {
    en: 'It\'s meal time!',
    ja: 'ごはんの時間です！'
  },
  'Về tủ lạnh': {
    en: 'Back to Fridge',
    ja: '冷蔵庫へ戻る'
  },
  'Cài đặt bếp nhà': {
    en: 'Install MiauCook App',
    ja: 'MiauCookアプリをインストール'
  },
  'Hồ sơ dinh dưỡng': {
    en: 'Nutrition profile',
    ja: '栄養プロフィール'
  },
  'Nhẹ (1-3 buổi/tuần)': {
    en: 'Light (1-3 sessions/wk)',
    ja: '軽め（週1〜3回）'
  },
  'Vừa (3-5 buổi/tuần)': {
    en: 'Moderate (3-5 sessions/wk)',
    ja: '普通（週3〜5回）'
  },
  'Năng động (6-7 buổi/tuần)': {
    en: 'Active (6-7 sessions/wk)',
    ja: '活発（週6〜7回）'
  },
  'Duy trì cân nặng': {
    en: 'Maintain weight',
    ja: '体重維持'
  },
  'Dưới 18 tuổi chỉ hỗ trợ mục tiêu Duy trì để đảm bảo phát triển tự nhiên.': {
    en: 'Under 18 only supports Maintain goal for healthy natural growth.',
    ja: '18歳未満は自然な成長のため「体重維持」のみ対応しています。'
  },
  'Khẩu phần & Nhắc nhở hết hạn': {
    en: 'Servings & Expiry Reminders',
    ja: '分量・期限リマインダー'
  },
  'Khẩu phần mặc định': {
    en: 'Default servings',
    ja: 'デフォルト人数'
  },
  'Giờ nhắc (0-23h)': {
    en: 'Reminder hour (0-23h)',
    ja: '通知時刻（0〜23時）'
  },
  'Bật nhắc hạn dùng': {
    en: 'Enable expiry reminders',
    ja: '期限リマインダーを有効にする'
  },
  'Lưu & Áp dụng': {
    en: 'Save & Apply',
    ja: '保存して適用'
  },
  'Tiếng Việt': {
    en: 'Vietnamese',
    ja: 'ベトナム語'
  },

  // Tên nhạc nền hiện trên button & BGM
  'Lofi Chill Bếp Ấm': {
    en: 'Cozy Kitchen Lofi Chill',
    ja: 'ほっこりキッチン・ローファイ'
  },
  'Piano Nấu Ăn Nhẹ Nhàng': {
    en: 'Gentle Cooking Piano',
    ja: 'お料理のためのやさしいピアノ'
  },
  'Cafe Jazz Ấm Cúng': {
    en: 'Rainy Afternoon Kitchen',
    ja: '雨の日の夕暮れキッチン'
  },
  'Bossa Nova Bếp Vui': {
    en: 'Soft Sunny Kitchen',
    ja: 'やさしい日差しのおうちキッチン'
  },
  'Nguồn nhạc nền:': {
    en: 'Background music sources:',
    ja: 'BGM出典：'
  },
  'Khát vọng 20 - UIT': {
    en: 'Khat Vong 20 - UIT',
    ja: 'カット・ヴォン 20 - UIT'
  },
  'Khát vọng 20 — Bài hát kỷ niệm 20 năm UIT': {
    en: 'Khat vong 20 — UIT 20th Anniversary Song',
    ja: 'カット・ヴォン 20 — UIT創立20周年記念ソング'
  },
  '· Võ Thiện Thanh (UIT Channel)': {
    en: '· Vo Thien Thanh (UIT Channel)',
    ja: '· ヴォー・ティエン・タイン (UIT Channel)'
  },
  'Lofi Chill Bếp Ấm —': {
    en: 'Cozy Kitchen Lofi Chill —',
    ja: 'ほっこりキッチン・ローファイ —'
  },
  'Piano Nấu Ăn Nhẹ Nhàng —': {
    en: 'Gentle Cooking Piano —',
    ja: 'お料理のためのやさしいピアノ —'
  },
  'Cafe Jazz Ấm Cúng —': {
    en: 'Rainy Afternoon Kitchen —',
    ja: '雨の日の夕暮れキッチン —'
  },
  'Bossa Nova Bếp Vui —': {
    en: 'Soft Sunny Kitchen —',
    ja: 'やさしい日差しのおうちキッチン —'
  },

  // Nhắc nhở & Thông báo
  'Nhắc trước hạn': {
    en: 'Remind before expiry',
    ja: '期限前の通知タイミング'
  },
  'Đúng ngày': {
    en: 'Same day',
    ja: '当日'
  },
  '1 ngày': {
    en: '1 day',
    ja: '1日前'
  },
  '2 ngày': {
    en: '2 days',
    ja: '2日前'
  },
  '3 ngày': {
    en: '3 days',
    ja: '3日前'
  },
  '5 ngày': {
    en: '5 days',
    ja: '5日前'
  },
  'NHẮC THEO NHỊP SINH HOẠT': {
    en: 'DAILY REMINDER RHYTHM',
    ja: '生活リズムで通知時刻を選択'
  },
  'Đi chợ sáng': {
    en: 'Morning shop',
    ja: '朝の買い物'
  },
  'Chuẩn bị trưa': {
    en: 'Lunch prep',
    ja: '昼の準備'
  },
  'Nấu tối': {
    en: 'Dinner cook',
    ja: '夕食づくり'
  },
  'Tùy chỉnh': {
    en: 'Custom',
    ja: 'カスタム'
  },
  'MiauCook nhắc hạn dùng': {
    en: 'MiauCook expiry reminder',
    ja: 'MiauCook 期限リマインダー'
  },
  'Mèo Méo nhắc nè: {name} sắp hết hạn rồi!': {
    en: 'Meo Meo reminds you: {name} is expiring soon!',
    ja: 'ミャオくんからのお知らせ：{name}の期限が近づいています！'
  },
  'Đã bật thông báo hệ thống & hẹn giờ nhắc hạn.': {
    en: 'System notifications & expiry reminders enabled.',
    ja: 'システム通知と期限リマインダーが有効になりました。'
  },
  'chưa cấu hình VAPID Push': {
    en: 'VAPID Push not configured',
    ja: 'VAPID Push未設定'
  },
  'Trình duyệt đang chặn thông báo hệ thống — hãy mở cài đặt trang web (banner trong app vẫn hoạt động).': {
    en: 'Browser is blocking system notifications — open site settings (in-app banners still work).',
    ja: 'ブラウザがシステム通知をブロックしています — サイト設定を開いてください（アプリ内バナーは動作します）。'
  },

  // Giao diện nấu ăn, cửa hàng & điều hướng
  'Chọn lượng nguyên liệu sẽ dùng khi nấu': {
    en: 'Choose ingredient amounts to use',
    ja: '調理に使う食材の量を選択'
  },
  'Theo công thức': {
    en: 'By recipe',
    ja: 'レシピ通り'
  },
  'Theo tủ lạnh có': {
    en: 'From fridge stock',
    ja: '冷蔵庫の在庫から'
  },
  'Xem video hướng dẫn trên YouTube': {
    en: 'Watch video guide on YouTube',
    ja: 'YouTubeで動画を見る'
  },
  'Đã có vị trí GPS — chọn cửa hàng gần bạn.': {
    en: 'GPS location found — choose a store near you.',
    ja: 'GPS位置情報を取得しました — 近くの店舗を選択してください。'
  },


  'Bách Hóa Xanh': {
    en: 'Bach Hoa Xanh',
    ja: 'バックホアサン'
  },
  'WinMart / WinMart+': {
    en: 'WinMart / WinMart+',
    ja: 'ウィンマート / WinMart+'
  },
  'Siêu thị tổng hợp': {
    en: 'Supermarket',
    ja: '総合スーパー'
  },

  'Chọn': {
    en: 'Select',
    ja: '選択'
  },
  'BẾP NHÀ · ĂN NGON, BỚT LÃNG PHÍ': {
    en: 'HOME KITCHEN · EAT WELL, WASTE LESS',
    ja: 'おうちキッチン・おいしく、ロスなく'
  },
  'Bếp nhà · Ăn ngon, bớt lãng phí': {
    en: 'Home kitchen · Eat well, waste less',
    ja: 'おうちキッチン・おいしく、ロスなく'
  },
  'Tủ lạnh của tôi': {
    en: 'My Fridge',
    ja: 'マイ冷蔵庫'
  },
  'Tủ lạnh': {
    en: 'Fridge',
    ja: '冷蔵庫'
  },
  'Món ăn': {
    en: 'Recipes',
    ja: 'レシピ'
  },
  'Thực đơn': {
    en: 'Meal Plan',
    ja: '献立'
  },
  'Đi chợ': {
    en: 'Shopping',
    ja: '買い物'
  },
  'Tổng kết': {
    en: 'Summary',
    ja: 'まとめ'
  },
  'Hết hạn': {
    en: 'Expired',
    ja: '期限切れ'
  },
  'Cần bỏ': {
    en: 'Discard',
    ja: '要整理'
  },
  'Sắp hết hạn': {
    en: 'Expiring soon',
    ja: 'まもなく期限'
  },
  '≤ 2 ngày': {
    en: '≤ 2 days',
    ja: '2日以内'
  },
  'Dùng sớm': {
    en: 'Use early',
    ja: 'お早めに'
  },
  '3-5 ngày': {
    en: '3-5 days',
    ja: '3〜5日'
  },
  'Còn lâu': {
    en: 'Fresh',
    ja: '新鮮'
  },
  '> 5 ngày': {
    en: '> 5 days',
    ja: '5日以上'
  },
  'Nguyên liệu của bạn': {
    en: 'Your Ingredients',
    ja: '冷蔵庫の食材'
  },
  'Tìm nhanh nguyên liệu trong tủ...': {
    en: 'Quick search in fridge...',
    ja: '食材をすばやく検索...'
  },
  'Danh sách': {
    en: 'List view',
    ja: 'リスト表示'
  },
  'Lưới 2 cột': {
    en: '2-col grid',
    ja: '2列グリッド'
  },
  'Hết hạn · Cần xử lý': {
    en: 'Expired · Action needed',
    ja: '期限切れ・要対応'
  },
  'Sắp hết hạn (≤ 2 ngày)': {
    en: 'Expiring soon (≤ 2 days)',
    ja: 'まもなく期限 (2日以内)'
  },
  'Dùng sớm (3–5 ngày)': {
    en: 'Use early (3–5 days)',
    ja: 'お早めに (3〜5日)'
  },
  'Còn lâu (> 5 ngày)': {
    en: 'Fresh (> 5 days)',
    ja: '新鮮 (5日以上)'
  },
  'Dọn tất cả': {
    en: 'Clear all',
    ja: 'すべて整理'
  },
  'Không có nguyên liệu nào khớp bộ lọc hiện tại.': {
    en: 'No ingredients match the current filter.',
    ja: '条件に一致する食材がありません。'
  },
  'Thêm nguyên liệu': {
    en: 'Add ingredient',
    ja: '食材を追加'
  },
  'Tủ lạnh đang trống,': {
    en: 'Your fridge is empty,',
    ja: '冷蔵庫は空です、'
  },
  'hãy thêm nguyên liệu đầu tiên': {
    en: 'add your first ingredient',
    ja: '最初の食材を追加しましょう'
  },
  'Một chiếc tủ lạnh gọn gàng,': {
    en: 'A tidy fridge,',
    ja: 'きれいな冷蔵庫で、'
  },
  'một bữa ăn ngon đang chờ bạn': {
    en: 'a delicious meal awaits you',
    ja: 'おいしい料理が待っています'
  },
  'Hôm nay': {
    en: 'Today',
    ja: '今日'
  },
  'Mèo Méo': {
    en: 'Meo Meo',
    ja: 'ミャオくん'
  },
  'Chạm để đổi câu': {
    en: 'Tap for a tip',
    ja: 'タップで一言'
  },
  'Meo! Hôm nay mình nấu món gì ngon đây?': {
    en: 'Meow! What delicious dish shall we cook today?',
    ja: 'ミャオ！今日は何を作ろうか？'
  },
  'Meo! Tủ lạnh trống trơn rồi, thêm vài nguyên liệu để Mèo Méo trổ tài nào!': {
    en: 'Meow! Fridge is empty, add some ingredients so Meo Meo can help!',
    ja: 'ミャオ！冷蔵庫が空だよ。食材を追加してね！'
  },
  'Mẹo Mèo Méo: Rau lá xanh bọc giấy thấm trước khi cất sẽ tươi lâu hơn đó meo!': {
    en: 'Meo Meo tip: Wrap leafy greens in paper towels to keep them fresh longer!',
    ja: 'ミャオくんの豆知識：葉物野菜はキッチンペーパーで包むと長持ちするよ！'
  },
  'Meow~ Bấm vào từng ô thống kê phía trên để lọc nhanh đồ sắp hết hạn nhé!': {
    en: 'Meow~ Tap any stat card above to quickly filter expiring items!',
    ja: 'ミャオ〜 上のカードをタップすると期限近い食材を絞り込めるよ！'
  },
  'Mèo Méo nhắc nhỏ: Đồ ăn thừa nên dùng hết trong vòng 2 ngày để giữ vị ngon nha!': {
    en: 'Meo Meo reminder: Finish leftovers within 2 days for best taste!',
    ja: 'ミャオくんメモ：残り物は2日以内に食べきろうね！'
  },
  'Meo! Khi tủ còn ít nguyên liệu, mở Kho công thức để tham khảo thêm món mới nhé!': {
    en: 'Meow! Open All Recipes to explore new dishes anytime!',
    ja: 'ミャオ！レシピ一覧からいつでも新しい料理を探せるよ！'
  },
  'Thêm một chút tươi ngon vào bếp nhà': {
    en: 'Add something fresh to your kitchen',
    ja: 'キッチンに新鮮な食材を追加'
  },
  'Chọn nhanh món hay dùng': {
    en: 'Quick-add staples',
    ja: 'よく使う食材をクイック追加'
  },
  'Tên nguyên liệu': {
    en: 'Ingredient',
    ja: '食材名'
  },
  'Gõ để chọn, ví dụ: Cà chua': {
    en: 'Type to select, e.g. Tomato',
    ja: '入力して選択（例：トマト）'
  },
  'Ví dụ: MeoMeo, MiauCook...': {
    en: 'e.g. MeoMeo, MiauCook...',
    ja: '例：MeoMeo, MiauCook...'
  },
  'Số lượng': {
    en: 'Quantity',
    ja: '数量'
  },
  'Đơn vị': {
    en: 'Unit',
    ja: '単位'
  },
  'Hạn sử dụng': {
    en: 'Expiry date',
    ja: '消費期限'
  },
  'Mẹo nhỏ': {
    en: 'Quick tip',
    ja: 'ヒント'
  },
  'Ghi đúng hạn dùng để nhận gợi ý món phù hợp': {
    en: 'Accurate expiry dates give better recipe ideas',
    ja: '正確な期限で最適なレシピを提案します'
  },
  'Thêm vào tủ lạnh': {
    en: 'Add to fridge',
    ja: '冷蔵庫に追加'
  },
  'Sửa nguyên liệu': {
    en: 'Edit ingredient',
    ja: '食材を編集'
  },
  'Xóa nguyên liệu': {
    en: 'Delete ingredient',
    ja: '食材を削除'
  },
  'Lưu thay đổi': {
    en: 'Save changes',
    ja: '変更を保存'
  },
  'Gợi ý món': {
    en: 'Recipe Ideas',
    ja: 'おすすめレシピ'
  },
  'Nấu từ những gì bạn đang có': {
    en: 'Cook with what you already have',
    ja: '今ある食材で作れる料理'
  },
  'Gợi ý dựa trên': {
    en: 'Suggested based on',
    ja: 'おすすめの基準'
  },
  'Kho công thức': {
    en: 'All Recipes',
    ja: 'レシピ一覧'
  },
  'Tất cả món ăn để tham khảo': {
    en: 'All recipes for reference',
    ja: 'すべての参考レシピ'
  },
  'Tìm tên món hoặc nguyên liệu...': {
    en: 'Search dish or ingredient...',
    ja: '料理名や食材で検索...'
  },
  'Tất cả': {
    en: 'All',
    ja: 'すべて'
  },
  'Yêu thích': {
    en: 'Favorites',
    ja: 'お気に入り'
  },
  'Bữa sáng': {
    en: 'Breakfast',
    ja: '朝食'
  },
  'Bữa trưa': {
    en: 'Lunch',
    ja: '昼食'
  },
  'Bữa tối': {
    en: 'Dinner',
    ja: '夕食'
  },
  'Món canh': {
    en: 'Soups',
    ja: '汁物・スープ'
  },
  'Món xào & rau': {
    en: 'Stir-fry & Veggies',
    ja: '炒め物・野菜'
  },
  'Nấu nhanh': {
    en: 'Quick cook',
    ja: '時短レシピ'
  },
  'Đủ nguyên liệu': {
    en: 'All ready',
    ja: '食材揃い'
  },
  'Chưa có nguyên liệu': {
    en: 'Missing ingredients',
    ja: '食材なし'
  },
  'Hay nấu giờ này': {
    en: 'Often cooked now',
    ja: 'よく作る時間'
  },
  'Chi tiết món': {
    en: 'Recipe Details',
    ja: 'レシピ詳細'
  },
  'TỪ TỦ LẠNH ĐẾN BÀN ĂN': {
    en: 'FROM FRIDGE TO TABLE',
    ja: '冷蔵庫から食卓へ'
  },
  'Nguyên liệu': {
    en: 'Ingredients',
    ja: '材料'
  },
  'Cần dùng': {
    en: 'Needed',
    ja: '必要量'
  },
  'Trong tủ': {
    en: 'In fridge',
    ja: '在庫'
  },
  'Chưa có': {
    en: 'Missing',
    ja: 'なし'
  },
  'Đủ': {
    en: 'Enough',
    ja: '十分'
  },
  '+ Thêm vào danh sách đi chợ': {
    en: '+ Add to shopping list',
    ja: '+ 買い物リストに追加'
  },
  '✓ Đã thêm vào Danh sách đi chợ': {
    en: '✓ Added to shopping list',
    ja: '✓ 買い物リストに追加済み'
  },
  'Tìm nơi mua gần nhất': {
    en: 'Find nearby stores',
    ja: '近くのスーパーを探す'
  },
  'Bắt đầu nấu': {
    en: 'Start cooking',
    ja: '料理を始める'
  },
  'Hoàn tất nấu': {
    en: 'Finish cooking',
    ja: '料理完了'
  },
  'Các bước thực hiện': {
    en: 'Cooking Steps',
    ja: '作り方'
  },
  'Xem hướng dẫn trên YouTube': {
    en: 'Watch on YouTube',
    ja: 'YouTubeで見る'
  },
  'Thực đơn tuần': {
    en: 'Weekly Meal Plan',
    ja: '今週の献立'
  },
  'Thực đơn 7 ngày': {
    en: '7-Day Meal Plan',
    ja: '7日間の献立'
  },
  'CN': {
    en: 'Sun',
    ja: '日'
  },
  'T2': {
    en: 'Mon',
    ja: '月'
  },
  'T3': {
    en: 'Tue',
    ja: '火'
  },
  'T4': {
    en: 'Wed',
    ja: '水'
  },
  'T5': {
    en: 'Thu',
    ja: '木'
  },
  'T6': {
    en: 'Fri',
    ja: '金'
  },
  'T7': {
    en: 'Sat',
    ja: '土'
  },
  'Năng lượng của bạn:': {
    en: 'Your calories:',
    ja: '摂取カロリー：'
  },
  'Chưa có món': {
    en: 'No dish yet',
    ja: '料理なし'
  },
  'Theo ngày': {
    en: 'Daily',
    ja: '日別'
  },
  'Xem cả tuần': {
    en: 'Full week',
    ja: '週間表示'
  },
  'Giá sản phẩm mang tính chất tham khảo, có thể sai lệch một chút với nơi bạn sống.': {
    en: 'Prices are for reference only and may vary by location.',
    ja: '価格は参考値であり、地域によって異なる場合があります。'
  },
  'Không có nguyên liệu nào cho lựa chọn này.': {
    en: 'No ingredients for this selection.',
    ja: 'この選択に該当する食材はありません。'
  },
  'Lượng đang có sẽ hết hạn trước ngày nấu; mua gần ngày dùng.': {
    en: 'Current stock will expire before cooking; buy closer to use.',
    ja: '在庫は調理日前に期限切れになるため、直前に購入してください。'
  },
  'Cần': {
    en: 'Need',
    ja: '必要'
  },
  'Có sẵn': {
    en: 'Have',
    ja: '在庫'
  },
  'Cần mua': {
    en: 'To buy',
    ja: '購入'
  },
  'Tuần đạt mục tiêu!': {
    en: 'Goal achieved!',
    ja: '目標達成！'
  },
  'Tuyệt vời! Bạn đã cứu trên 80% nguyên liệu': {
    en: 'Awesome! You saved over 80% of ingredients',
    ja: '素晴らしい！食材の80%以上を救いました'
  },
  'Chuỗi giữ nguyên': {
    en: 'Streak maintained',
    ja: '連続記録キープ'
  },
  'Dưới 3 lô hết hạn trong tuần, chuỗi không đổi': {
    en: 'Under 3 expiring batches this week, streak unchanged',
    ja: '今週の期限食材が3件未満のため記録は維持されます'
  },
  'Cần cố gắng thêm': {
    en: 'Keep trying',
    ja: 'もう少し頑張ろう'
  },
  'Tuần này dưới 80% nguyên liệu sắp hết hạn': {
    en: 'Under 80% of expiring ingredients used this week',
    ja: '今週は期限近い食材の消費が80%未満でした'
  },
  'Chuỗi đang tạm dừng': {
    en: 'Streak paused',
    ja: '記録一時停止中'
  },
  'Quay lại thêm & nấu ăn để tiếp tục chuỗi': {
    en: 'Add ingredients & cook to resume your streak',
    ja: '食材を追加して料理を再開しましょう'
  },
  'Ít vận động': {
    en: 'Sedentary',
    ja: '運動少なめ'
  },
  'Vận động nhẹ': {
    en: 'Lightly active',
    ja: '軽い運動'
  },
  'Vận động vừa': {
    en: 'Moderately active',
    ja: '適度な運動'
  },
  'Vận động nhiều': {
    en: 'Very active',
    ja: '活発な運動'
  },
  'Rất năng động': {
    en: 'Extra active',
    ja: '非常に活発'
  },
  'Ngồi nhiều': {
    en: 'Mostly sitting',
    ja: 'デスクワーク中心'
  },
  '1–3 buổi/tuần': {
    en: '1–3 days/wk',
    ja: '週1〜3回'
  },
  '3–5 buổi/tuần': {
    en: '3–5 days/wk',
    ja: '週3〜5回'
  },
  '6–7 buổi/tuần': {
    en: '6–7 days/wk',
    ja: '週6〜7回'
  },
  '2 lần/ngày': {
    en: '2x/day',
    ja: '1日2回'
  },
  'Vận động nhẹ (1–3 buổi/tuần)': {
    en: 'Lightly active (1–3 days/wk)',
    ja: '軽い運動（週1〜3回）'
  },
  'Vận động vừa (3–5 buổi/tuần)': {
    en: 'Moderately active (3–5 days/wk)',
    ja: '適度な運動（週3〜5回）'
  },
  'Vận động nhiều (6–7 buổi/tuần)': {
    en: 'Very active (6–7 days/wk)',
    ja: '活発な運動（週6〜7回）'
  },
  'Rất năng động (2 lần/ngày)': {
    en: 'Extra active (2x/day)',
    ja: '非常に活発（1日2回）'
  },
  'Ít vận động (ngồi nhiều)': {
    en: 'Sedentary (mostly sitting)',
    ja: '運動少なめ（デスクワーク中心）'
  },
  'Gram (g)': {
    en: 'Gram (g)',
    ja: 'グラム (g)'
  },
  'Kilogram (kg)': {
    en: 'Kilogram (kg)',
    ja: 'キログラム (kg)'
  },
  'Lít (l)': {
    en: 'Liter (l)',
    ja: 'リットル (l)'
  },
  'Quả': {
    en: 'Piece',
    ja: '個'
  },
  'Gói': {
    en: 'Pack',
    ja: '袋'
  },
  'Hũ': {
    en: 'Jar',
    ja: '瓶'
  },
  'Nhánh': {
    en: 'Sprig',
    ja: '本'
  },
  'Củ': {
    en: 'Bulb',
    ja: '個'
  },
  'Trái': {
    en: 'Fruit/Piece',
    ja: '個'
  },
  'Miếng': {
    en: 'Slice',
    ja: '切れ'
  },
  'Bó': {
    en: 'Bunch',
    ja: '束'
  },
  'Phần': {
    en: 'Serving',
    ja: '人分'
  },
  'Gợi ý cân bằng dinh dưỡng 7 ngày': {
    en: '7-day balanced nutrition plan',
    ja: '7日間の栄養バランス献立'
  },
  'Tạo lại': {
    en: 'Regenerate',
    ja: '再作成'
  },
  'Cập nhật đi chợ': {
    en: 'Sync shopping',
    ja: '買い物に反映'
  },
  'Đã bỏ bữa': {
    en: 'Skipped',
    ja: 'スキップ済み'
  },
  'Hoàn tác': {
    en: 'Undo',
    ja: '元に戻す'
  },
  'Đổi món': {
    en: 'Swap dish',
    ja: '料理を変更'
  },
  'Bỏ bữa': {
    en: 'Skip meal',
    ja: 'スキップ'
  },
  'Sáng': {
    en: 'Breakfast',
    ja: '朝食'
  },
  'Trưa': {
    en: 'Lunch',
    ja: '昼食'
  },
  'Tối': {
    en: 'Dinner',
    ja: '夕食'
  },
  'Đi chợ tuần': {
    en: 'Weekly Shopping',
    ja: '週間買い物'
  },
  'Tổng kết tuần': {
    en: 'Weekly Summary',
    ja: '週間まとめ'
  },
  'TUẦN ĐẦU': {
    en: 'FIRST WEEK',
    ja: '初週'
  },
  'TUẦN XANH': {
    en: 'GREEN WEEK',
    ja: 'グリーン週'
  },
  'TUẦN ĐỎ': {
    en: 'RED WEEK',
    ja: 'レッド週'
  },
  'TUẦN NGHỈ': {
    en: 'REST WEEK',
    ja: 'お休み週'
  },
  'TẠM DỪNG': {
    en: 'PAUSED',
    ja: '一時停止'
  },
  'Chào mừng!': {
    en: 'Welcome!',
    ja: 'ようこそ！'
  },
  'Thêm nguyên liệu và nấu ăn để bắt đầu chuỗi tuần xanh': {
    en: 'Add ingredients and cook to start your green streak',
    ja: '食材を追加して料理を始めよう'
  },
  'Nguyên liệu cứu được': {
    en: 'Ingredients saved',
    ja: '救った食材'
  },
  'Tiền tiết kiệm (ước tính)': {
    en: 'Money saved (est.)',
    ja: '節約額（推定）'
  },
  'Chưa đủ dữ liệu': {
    en: 'Not enough data',
    ja: 'データ不足'
  },
  'Cần có lô đến hạn trong tuần để tính %': {
    en: 'Needs expiring batches this week to calc %',
    ja: '計算には今週期限の食材が必要です'
  },
  'Ước tính theo giá chợ tham khảo': {
    en: 'Estimated by market reference prices',
    ja: '参考市場価格に基づく推定'
  },
  'Gia vị:': {
    en: 'Seasonings:',
    ja: '調味料:'
  },
  'Mẹo:': {
    en: 'Tip:',
    ja: 'コツ:'
  },
  'Hoàn thành món ăn': {
    en: 'Finish cooking',
    ja: '料理を完了する'
  },
  'Nhật ký đã nấu gần đây': {
    en: 'Recent cooking log',
    ja: '最近の料理履歴'
  },
  'Chưa có món nào được ghi nhận. Khi hoàn thành nấu ăn, món sẽ lưu tại đây.': {
    en: 'No cooked dishes yet. Completed meals will appear here.',
    ja: 'まだ料理履歴がありません。料理を完了するとここに記録されます。'
  },
  'Thời gian': { en: 'Cook time', ja: '調理時間' },
  'Năng lượng': { en: 'Calories', ja: 'カロリー' },
  'Độ khó': { en: 'Difficulty', ja: '難易度' },
  'Dễ': { en: 'Easy', ja: '簡単' },
  'Trung bình': { en: 'Medium', ja: '普通' },
  'Khó': { en: 'Hard', ja: '難しい' },
  ...RECIPE_I18N_MAP,
  'Calo trung bình mỗi ngày (đã nấu)': { en: 'Avg daily calories (cooked)', ja: '1日の平均カロリー（調理分）' },
  'Chưa có nhật ký nấu ăn trong tuần này': { en: 'No cooking logs this week yet', ja: '今週の調理記録はまだありません' },
  'So với tuần trước': { en: 'Compared to last week', ja: '先週との比較' },
  'Các tuần trước': { en: 'Past weeks', ja: '過去の週' },
  'Số liệu tự khai báo (dựa trên dữ liệu do người dùng nhập, chưa được kiểm chứng).': { en: 'Self-reported figures based on user input.', ja: 'ユーザー入力に基づく参考値です。' },
  'Hồ sơ của bạn': { en: 'Your Profile', ja: 'プロフィール' },
  'Để MiauCook tính lượng calo phù hợp': { en: 'For MiauCook to calculate your calories', ja: 'MiauCookのカロリー計算用' },
  'Đổi ảnh đại diện': { en: 'Change avatar', ja: 'アイコンを変更' },
  'Dùng icon mèo mặc định': { en: 'Use default cat icon', ja: 'デフォルト猫に戻す' },
  'Tuổi': { en: 'Age', ja: '年齢' },
  'Giới tính': { en: 'Gender', ja: '性別' },
  'Chọn giới tính': { en: 'Select gender', ja: '性別を選択' },
  'Nữ': { en: 'Female', ja: '女性' },
  'Nam': { en: 'Male', ja: '男性' },
  'Chiều cao': { en: 'Height', ja: '身長' },
  'Chiều cao (cm)': { en: 'Height (cm)', ja: '身長 (cm)' },
  'Cân nặng': { en: 'Weight', ja: '体重' },
  'Cân nặng (kg)': { en: 'Weight (kg)', ja: '体重 (kg)' },
  'Mức vận động': { en: 'Activity level', ja: '活動レベル' },
  'Chọn mức vận động': { en: 'Select activity level', ja: '活動レベルを選択' },
  'Mục tiêu': { en: 'Goal', ja: '目標' },
  'Giảm cân': { en: 'Lose weight', ja: '減量' },
  'Giữ cân': { en: 'Maintain', ja: '維持' },
  'Tăng cân': { en: 'Gain weight', ja: '増量' },
  'Số người ăn mặc định theo bữa': { en: 'Default servings per meal', ja: '食事ごとのデフォルト人数' },
  'Khi nấu cho nhiều người, hệ thống chia đều phần ăn để tính đúng kcal cho riêng bạn.': { en: 'When cooking for multiple people, calories are divided evenly for your portion.', ja: '複数人分を作る場合、1人あたりのカロリーを自動で計算します。' },
  'XEM TRƯỚC': { en: 'PREVIEW', ja: 'プレビュー' },
  'Mục tiêu calo mỗi ngày của bạn': { en: 'Your daily calorie target', ja: '1日の目標カロリー' },
  'Lưu hồ sơ': { en: 'Save profile', ja: 'プロフィールを保存' },
  'Đi ăn ngoài': { en: 'Eat out', ja: '外食する' },
  'Nấu ăn ở nhà': { en: 'Cook at home', ja: 'おうちで作る' },
  'Ở lại app': { en: 'Stay in app', ja: 'アプリに残る' },
  'Thoát app': { en: 'Exit app', ja: 'アプリを閉じる' },
  'Hôm nay bạn chọn nấu ăn ở nhà hay đi ăn ngoài?': { en: 'Will you cook at home or eat out today?', ja: '今日はおうちで作りますか？外食にしますか？' },
  'Chúc bạn có một bữa ăn ngon miệng!': { en: 'Enjoy your meal!', ja: 'おいしく召し上がれ！' },
  'Hẹn gặp lại bạn ở bữa tiếp theo trên MiauCook nhé.': { en: 'See you at your next meal on MiauCook!', ja: '次の食事でまたお会いしましょう！' },
  'Cài đặt ứng dụng': { en: 'App Settings', ja: 'アプリ設定' },
  'Tùy chỉnh ngôn ngữ, nhạc nền và thông báo': { en: 'Customize language, music & notifications', ja: '言語・BGM・通知をカスタマイズ' },
  'Ngôn ngữ hiển thị': { en: 'Display Language', ja: '表示言語' },
  'Nhạc nền & Âm thanh': { en: 'Background Music & Sound', ja: 'BGM・効果音' },
  'Bật nhạc nền': { en: 'Background music', ja: 'BGMを再生' },
  'Âm thanh khi ấn': { en: 'Tap sound effects', ja: 'タップ効果音' },
  'Chọn nhạc gợi ý': { en: 'Music presets', ja: 'おすすめBGM' },
  'Link YouTube / ID bài nhạc': { en: 'YouTube Link / Video ID', ja: 'YouTubeリンク / 動画ID' },
  'Đổi bài': { en: 'Apply', ja: '変更' },
  'Thông báo & Lời nhắn': { en: 'Notifications & Custom Message', ja: '通知・カスタムメッセージ' },
  'Bật nhắc nhở hạn dùng': { en: 'Enable expiry reminders', ja: '期限通知を有効にする' },
  'Báo trước (ngày)': { en: 'Days before', ja: '何日前に通知' },
  'Giờ (0-23)': { en: 'Hour (0-23)', ja: '時 (0-23)' },
  'Phút (0-59)': { en: 'Minute (0-59)', ja: '分 (0-59)' },
  'Tiêu đề thông báo': { en: 'Notification title', ja: '通知タイトル' },
  'Lời nhắn tùy chỉnh (dùng {name})': { en: 'Custom message (use {name})', ja: 'カスタムメッセージ ({name}で食材名)' },
  'Gửi thử thông báo': { en: 'Test notification', ja: 'テスト通知を送る' },
  'Lưu cài đặt': { en: 'Save settings', ja: '設定を保存' },
  'Tìm mua nguyên liệu': { en: 'Find stores nearby', ja: '近くの店を探す' },
  'Khát vọng 20 - UIT': { en: 'Khát vọng 20 - UIT', ja: 'Khát vọng 20 - UIT' },
  'Lofi Chill Bếp Ấm': { en: 'Warm Kitchen Lofi', ja: 'ほっこりキッチン Lofi' },
  'Piano Nhẹ Nhàng': { en: 'Gentle Piano', ja: 'やさしいピアノ' },
  'Chọn bài nhạc nền': { en: 'Choose background track', ja: 'BGMを選択' },
  'Âm lượng nhạc nền': { en: 'Background volume', ja: 'BGM音量' },
  'Trên điện thoại, nếu nhạc chưa phát, hãy chạm nút phát trên video. iPhone/iPad cần chỉnh âm lượng bằng nút của thiết bị.': {
    en: 'On phones, tap the video play button if music does not start. On iPhone/iPad, use the device buttons to adjust volume.',
    ja: 'スマートフォンで再生されない場合は、動画の再生ボタンをタップしてください。iPhone/iPadでは本体の音量ボタンを使ってください。'
  },
  'Ước tính tham khảo, không phải tư vấn y tế. Dữ liệu chỉ lưu trên máy bạn.': { en: 'Reference estimate only, not medical advice. Data stays on your device.', ja: '参考値であり医療助言ではありません。データは端末内にのみ保存されます。' },
  'Mở bản đồ siêu thị': { en: 'Open store map', ja: 'スーパー地図を開く' },
  'Tìm siêu thị gần bạn có đủ món cần mua': { en: 'Find nearby stores with your missing items', ja: '不足食材が揃う近くの店を探す' },
  'Đã mua thì thêm vào tủ': { en: 'Add purchased items to fridge', ja: '購入済みを冷蔵庫に追加' },
  'Chưa bật vị trí — bấm cửa hàng để tìm trên Maps.': { en: 'Location off — tap a store to search on Maps.', ja: '位置情報オフ — 店をタップして地図で検索' },
  'Chợ dân sinh': { en: 'Local market', ja: 'ローカル市場' },
  '🧺 Chợ dân sinh': { en: '🧺 Local market', ja: '🧺 ローカル市場' },
  
  '🛒 Siêu thị tổng hợp': { en: '🛒 Supermarket', ja: '🛒 総合スーパー' },
  'Đang có': { en: 'In stock', ja: '在庫' },
  'Chọn lượng nguyên liệu sẽ dùng khi nấu': {
    en: 'Choose ingredient amounts to use',
    ja: '調理に使う食材の量を選択'
  },
  'Thay thế:': { en: 'Substitutes:', ja: '代用食材：' },
  'Cách làm': { en: 'Instructions', ja: '作り方' },
  'Trời mát mẻ': { en: 'Cool weather', ja: '涼しい天気' },
  'Trời nắng': { en: 'Sunny', ja: '晴れ' },
  'Trời mưa': { en: 'Rainy', ja: '雨' },
  'Trời lạnh': { en: 'Cold', ja: '寒い' },
  'Trời nóng': { en: 'Hot', ja: '暑い' },
  'Trời ẩm': { en: 'Humid', ja: '蒸し暑い' },
  'Đang tải thời tiết...': { en: 'Loading weather...', ja: '天気を取得中...' },
  'Đóng': { en: 'Close', ja: '閉じる' },
  'Hủy': { en: 'Cancel', ja: 'キャンセル' },
  'Tài khoản & Đồng bộ': { en: 'Account & Sync', ja: 'アカウント・同期' },
  'Đăng nhập để lưu tủ lạnh, hồ sơ & thực đơn sang thiết bị khác': { en: 'Sign in to sync your fridge, profile & meal plan across devices', ja: 'ログインして冷蔵庫・プロフィール・献立を別端末と同期' },
  'Chế độ Khách (lưu trên máy)': { en: 'Guest Mode (saved locally)', ja: 'ゲストモード（端末内保存）' },
  'Đăng nhập bên dưới để sao lưu tủ lạnh, hồ sơ & thực đơn sang thiết bị khác.': { en: 'Sign in below to back up your fridge, profile & meal plan to the cloud.', ja: '下からログインして冷蔵庫・プロフィール・献立をクラウドに保存できます。' },
  'Tiếp tục với Google': { en: 'Continue with Google', ja: 'Googleで続ける' },
  'hoặc dùng Email': { en: 'or use Email', ja: 'またはメールで' },
  'Đăng nhập': { en: 'Sign in', ja: 'ログイン' },
  'Đăng ký': { en: 'Sign up', ja: '新規登録' },
  'Mật khẩu': { en: 'Password', ja: 'パスワード' },
  'Tối thiểu 6 ký tự': { en: 'At least 6 characters', ja: '6文字以上' },
  'Đăng nhập bằng Email': { en: 'Sign in with Email', ja: 'メールでログイン' },
  'Tạo tài khoản bằng Email': { en: 'Create account with Email', ja: 'メールでアカウント作成' },
  'Đồng bộ ngay': { en: 'Sync now', ja: '今すぐ同期' },
  'Đăng xuất': { en: 'Sign out', ja: 'ログアウト' },
  'Món chính': { en: 'Main dish', ja: '主菜' },
  'Món mặn': { en: 'Savory dish', ja: 'おかず' },
  'Món rau': { en: 'Veggie dish', ja: '野菜料理' },
  'Món xào': { en: 'Stir-fry', ja: '炒め物' },
  'Món ăn kèm': { en: 'Side dish', ja: '副菜' },
  'Đồ ăn thừa': { en: 'Leftover', ja: '残り物' },
  // 78 nguyên liệu
  'Rau ngót': { en: 'Katuk leaves', ja: 'アマメシバ' },
  'Thịt nạc': { en: 'Lean pork', ja: '豚赤身肉' },
  'Hành tím': { en: 'Shallot', ja: 'エシャロット' },
  'Tỏi': { en: 'Garlic', ja: 'ニンニク' },
  'Thịt ba chỉ': { en: 'Pork belly', ja: '豚バラ肉' },
  'Trứng cút': { en: 'Quail eggs', ja: 'うずらの卵' },
  'Hành lá': { en: 'Scallion', ja: '長ねぎ' },
  'Ớt sừng': { en: 'Chili pepper', ja: '唐辛子' },
  'Rau cải thìa': { en: 'Bok choy', ja: 'チンゲンサイ' },
  'Thịt heo băm': { en: 'Ground pork', ja: '豚ひき肉' },
  'Gừng': { en: 'Ginger', ja: '生姜' },
  'Rau muống': { en: 'Water spinach', ja: '空芯菜' },
  'Dưa leo': { en: 'Cucumber', ja: 'きゅうり' },
  'Cà rốt': { en: 'Carrot', ja: 'にんじん' },
  'Cá thu tươi': { en: 'Fresh mackerel', ja: 'サバ' },
  'Thơm (Dứa)': { en: 'Pineapple', ja: 'パイナップル' },
  'Cá bông lau': { en: 'Basa fish', ja: 'バサ魚' },
  'Giá đỗ': { en: 'Bean sprouts', ja: 'もやし' },
  'Cà chua': { en: 'Tomato', ja: 'トマト' },
  'Bạc hà (Dọc mùng)': { en: 'Elephant ear stalk', ja: 'ハスイモの茎' },
  'Ngò om': { en: 'Rice paddy herb', ja: 'コメナズナ' },
  'Bún tươi': { en: 'Fresh rice vermicelli', ja: '生米麺（ブン）' },
  'Cà pháo': { en: 'Thai eggplant', ja: '小なす' },
  'Chanh': { en: 'Lime', ja: 'ライム' },
  'Trứng vịt/Trứng gà': { en: 'Eggs', ja: '卵' },
  'Trứng gà': { en: 'Chicken eggs', ja: '鶏卵' },
  'Nước dừa': { en: 'Coconut water', ja: 'ココナッツウォーター' },
  'Tôm tươi': { en: 'Fresh shrimp', ja: '生エビ' },
  'Rau mồng tơi': { en: 'Malabar spinach', ja: 'ツルムラサキ' },
  'Ngò rí': { en: 'Cilantro', ja: 'パクチー' },
  'Cá điêu hồng': { en: 'Red tilapia', ja: 'イズミダイ' },
  'Thịt bò': { en: 'Beef', ja: '牛肉' },
  'Bông cải trắng': { en: 'Cauliflower', ja: 'カリフラワー' },
  'Bông cải xanh': { en: 'Broccoli', ja: 'ブロッコリー' },
  'Nấm rơm': { en: 'Straw mushrooms', ja: 'フクロタケ' },
  'Bí đỏ': { en: 'Pumpkin', ja: 'かぼちゃ' },
  'Nấm tuyết khô': { en: 'Dried snow fungus', ja: '白キクラゲ' },
  'Sườn heo': { en: 'Pork ribs', ja: '豚スペアリブ' },
  'Khoai tây': { en: 'Potato', ja: 'じゃがいも' },
  'Đậu hũ': { en: 'Tofu', ja: '豆腐' },
  'Đậu phụ': { en: 'Tofu', ja: '豆腐' },
  'Nấm đùi gà': { en: 'King oyster mushroom', ja: 'エリンギ' },
  'Đậu đũa': { en: 'Yardlong beans', ja: 'ささげ豆' },
  'Rong biển khô': { en: 'Dried seaweed', ja: '乾燥わかめ' },
  'Thịt gà': { en: 'Chicken', ja: '鶏肉' },
  'Lá chanh': { en: 'Kaffir lime leaves', ja: 'こぶみかんの葉' },
  'Sả': { en: 'Lemongrass', ja: 'レモングラス' },
  'Hành tây': { en: 'Onion', ja: '玉ねぎ' },
  'Rau răm': { en: 'Vietnamese coriander', ja: 'タデ' },
  'Rau húng lủi': { en: 'Mint', ja: 'ミント' },
  'Chân giò heo': { en: 'Pork hock', ja: '豚足' },
  'Măng': { en: 'Bamboo shoots', ja: 'たけのこ' },
  'Cá nục': { en: 'Scad fish', ja: 'ムロアジ' },
  'Mía cây': { en: 'Sugarcane', ja: 'サトウキビ' },
  'Bí đao': { en: 'Winter melon', ja: '冬瓜' },
  'Rau dền': { en: 'Amaranth greens', ja: 'ヒユナ' },
  'Vè mực': { en: 'Squid fins', ja: 'イカの耳' },
  'Khoai lang': { en: 'Sweet potato', ja: 'さつまいも' },
  'Giò sống': { en: 'Pork paste', ja: '豚すり身' },
  'Đậu phộng rang': { en: 'Roasted peanuts', ja: '煎りピーナッツ' },
  'Đậu bắp': { en: 'Okra', ja: 'オクラ' },
  'Đùi gà': { en: 'Chicken drumsticks', ja: '鶏もも肉' },
  'Ớt chuông': { en: 'Bell pepper', ja: 'パプリカ' },
  'Nấm đông cô': { en: 'Shiitake mushroom', ja: 'しいたけ' },
  'Xúc xích': { en: 'Sausage', ja: 'ソーセージ' },
  'Rong biển cuộn cơm': { en: 'Nori sheets', ja: '焼き海苔' },
  'Mì ăn liền': { en: 'Instant noodles', ja: 'インスタント麺' },
  'Sữa chua': { en: 'Yogurt', ja: 'ヨーグルト' },
  'Cà tím': { en: 'Eggplant', ja: 'なす' },
  'Nước cốt dừa đóng hộp': { en: 'Canned coconut milk', ja: 'ココナッツミルク缶' },
  'Sữa tươi không đường': { en: 'Unsweetened milk', ja: '無糖牛乳' },
  'Bánh mì': { en: 'Bread', ja: 'パン' },
  'Bò viên': { en: 'Beef balls', ja: '牛肉団子' },
  'Bắp cải': { en: 'Cabbage', ja: 'キャベツ' },
  'Nấm kim châm': { en: 'Enoki mushroom', ja: 'えのき茸' },
  'Thịt hộp': { en: 'Canned meat', ja: 'ランチョンミート' },
  'Cá mòi đóng hộp': { en: 'Canned sardines', ja: 'イワシ缶' },
  'Lạp xưởng': { en: 'Chinese sausage', ja: '腸詰め' },
  'Kimchi đóng hộp': { en: 'Canned kimchi', ja: 'キムチ缶' },
  'Gạo tẻ': { en: 'Jasmine rice', ja: '白米' },
  'Cá hồi': { en: 'Salmon', ja: 'サーモン' },
  // 53 món ăn
  'Canh rau ngót nấu thịt nạc': { en: 'Katuk Leaf & Lean Pork Soup', ja: 'アマメシバと豚赤身のスープ' },
  'Thịt ba chỉ kho trứng cút': { en: 'Braised Pork Belly with Quail Eggs', ja: '豚バラとうずら卵の角煮' },
  'Canh rau cải thìa thịt bằm': { en: 'Bok Choy & Ground Pork Soup', ja: 'チンゲンサイと豚ひき肉のスープ' },
  'Rau muống xào tỏi': { en: 'Stir-fried Water Spinach with Garlic', ja: '空芯菜のニンニク炒め' },
  'Dưa leo muối chua ngọt': { en: 'Sweet & Sour Pickled Cucumber', ja: 'きゅうりの甘酢漬け' },
  'Cá thu kho thơm': { en: 'Braised Mackerel with Pineapple', ja: 'サバとパイナップルの煮込み' },
  'Canh chua cá bông lau': { en: 'Sweet & Sour Basa Fish Soup', ja: 'バサ魚の酸辣スープ' },
  'Cà pháo muối xổi': { en: 'Quick Pickled Thai Eggplant', ja: '小なすの浅漬け' },
  'Thịt kho tàu': { en: 'Vietnamese Caramelized Pork', ja: 'ベトナム風豚の角煮' },
  'Canh mồng tơi nấu tôm': { en: 'Malabar Spinach & Shrimp Soup', ja: 'ツルムラサキとエビのスープ' },
  'Cá điêu hồng chiên giòn': { en: 'Crispy Fried Red Tilapia', ja: 'イズミダイのカリカリ揚げ' },
  'Bông cải xào thịt bò': { en: 'Stir-fried Broccoli & Beef', ja: 'ブロッコリーと牛肉の炒め物' },
  'Trứng hấp nấm rơm thịt băm': { en: 'Steamed Eggs with Mushrooms & Pork', ja: 'ひき肉ときのこの茶碗蒸し風' },
  'Canh bí đỏ nấu tôm': { en: 'Pumpkin & Shrimp Soup', ja: 'かぼちゃとエビのスープ' },
  'Thịt kho tiêu': { en: 'Pepper Caramelized Pork', ja: '豚肉の黒胡椒煮' },
  'Canh sườn nấu khoai tây cà rốt': { en: 'Pork Rib, Potato & Carrot Soup', ja: 'スペアリブとじゃがいも人参スープ' },
  'Cải thìa xào dầu hào': { en: 'Bok Choy in Oyster Sauce', ja: 'チンゲンサイのオイスターソース炒め' },
  'Đậu hũ non sốt cà chua': { en: 'Silken Tofu in Tomato Sauce', ja: '絹ごし豆腐のトマトソース' },
  'Nấm đùi gà xào rau củ': { en: 'Stir-fried King Oyster Mushrooms & Veggies', ja: 'エリンギと野菜の炒め物' },
  'Canh rong biển đậu hũ': { en: 'Seaweed & Tofu Soup', ja: 'わかめと豆腐のスープ' },
  'Gà hấp lá chanh': { en: 'Steamed Chicken with Lime Leaves', ja: '鶏肉のこぶみかんの葉蒸し' },
  'Gỏi gà rau răm': { en: 'Shredded Chicken Salad', ja: '蒸し鶏のベトナム風サラダ' },
  'Giò heo hầm măng': { en: 'Braised Pork Hock with Bamboo Shoots', ja: '豚足とたけのこの煮込み' },
  'Rau muống luộc': { en: 'Boiled Water Spinach', ja: '茹で空芯菜' },
  'Trứng chiên': { en: 'Pan-fried Omelette', ja: '卵焼き' },
  'Cá nục kho cà chua': { en: 'Braised Scad Fish in Tomato Sauce', ja: 'ムロアジのトマト煮込み' },
  'Gà hấp hành': { en: 'Steamed Chicken with Scallions', ja: '鶏肉のねぎ蒸し' },
  'Canh bí đao nấu tôm': { en: 'Winter Melon & Shrimp Soup', ja: '冬瓜とエビのスープ' },
  'Thịt nạc kho rim': { en: 'Caramelized Lean Pork', ja: '豚赤身の甘辛煮' },
  'Canh rau dền nấu tôm': { en: 'Amaranth Greens & Shrimp Soup', ja: 'ヒユナとエビのスープ' },
  'Đậu hũ chiên sả': { en: 'Crispy Lemongrass Tofu', ja: 'レモングラス風味の揚げ豆腐' },
  'Tôm chiên sả': { en: 'Crispy Lemongrass Shrimp', ja: 'エビのレモングラス揚げ' },
  'Trứng luộc': { en: 'Boiled Eggs', ja: 'ゆで卵' },
  'Thịt heo quay chảo': { en: 'Pan-roasted Crispy Pork', ja: 'フライパン焼きチャーシュー' },
  'Vè mực nướng sa tế': { en: 'Grilled Satay Squid Fins', ja: 'イカのサテ焼き' },
  'Cá nục chiên nước mắm': { en: 'Crispy Scad with Fish Sauce', ja: 'ムロアジのヌクマム揚げ' },
  'Trứng chiên thịt bằm': { en: 'Ground Pork Omelette', ja: '豚ひき肉入り卵焼き' },
  'Bò xào khoai tây': { en: 'Stir-fried Beef with Potatoes', ja: '牛肉とじゃがいもの炒め物' },
  'Bắp cải cuộn thịt': { en: 'Stuffed Cabbage Rolls', ja: 'ロールキャベツ' },
  'Mực nhồi thịt': { en: 'Pork-stuffed Squid', ja: 'イカ飯風肉詰め' },
  'Tôm rim thịt': { en: 'Caramelized Shrimp & Pork', ja: 'エビと豚肉の甘辛煮' },
  'Đậu phụ tẩm hành': { en: 'Fried Tofu with Scallion Sauce', ja: '揚げ豆腐のねぎダレ' },
  'Canh chua cá nục': { en: 'Sweet & Sour Scad Fish Soup', ja: 'ムロアジの酸味スープ' },
  'Gà chiên mắm tỏi': { en: 'Garlic Fish Sauce Fried Chicken', ja: '鶏肉のニンニクヌクマム揚げ' },
  'Cơm trộn Hàn Quốc chay': { en: 'Vegetarian Bibimbap', ja: '精進ビビンバ' },
  'Kimbap': { en: 'Korean Kimbap', ja: 'キンパ' },
  'Canh cà chua trứng mây': { en: 'Tomato Egg Drop Soup', ja: 'トマトとふわふわ卵のスープ' },
  'Sườn xào chua ngọt': { en: 'Sweet & Sour Pork Ribs', ja: '酢豚風スペアリブ' },
  'Thịt bò xào giá đỗ': { en: 'Stir-fried Beef with Bean Sprouts', ja: '牛肉ともやし炒め' },
  'Canh sườn hầm bí đỏ': { en: 'Pork Rib & Pumpkin Soup', ja: 'スペアリブとかぼちゃのスープ' },
  'Đậu hũ nhồi thịt sốt cà chua': { en: 'Pork-stuffed Tofu in Tomato Sauce', ja: '肉詰め豆腐のトマト煮' },
  'Tôm xào bông cải xanh': { en: 'Stir-fried Shrimp with Broccoli', ja: 'エビとブロッコリー炒め' },
  'Canh thịt bò nấu cà chua': { en: 'Beef & Tomato Soup', ja: '牛肉とトマトのスープ' },
  'Trời nắng nóng': { en: 'Hot & sunny', ja: '暑い晴れ' },
  'Trời mát mẻ': { en: 'Cool weather', ja: '涼しい天気' },
  'Trời mưa': { en: 'Rainy weather', ja: '雨の日' },
  'Trời se lạnh': { en: 'Chilly weather', ja: '肌寒い天気' },
  'Bữa sáng': { en: 'Breakfast', ja: '朝食' },
  'Bữa trưa': { en: 'Lunch', ja: '昼食' },
  'Bữa tối': { en: 'Dinner', ja: '夕食' },
  'Bữa ăn': { en: 'Meal', ja: '食事' },
  'Hôm nay bạn chọn nấu ăn ở nhà hay đi ăn ngoài?': {
    en: 'Will you cook at home or eat out today?',
    ja: '今日はおうちで作りますか、それとも外食しますか？'
  },
  'Đi ăn ngoài': { en: 'Eat out', ja: '外食する' },
  'Nấu ăn ở nhà': { en: 'Cook at home', ja: 'おうちで作る' },
  'Ở lại app': { en: 'Stay in app', ja: 'アプリに残る' },
  'Thoát app': { en: 'Exit app', ja: 'アプリを閉じる' },
  'Đã hiểu! Chúc bạn có bữa ăn ngon miệng nhé. Hôm nay thực đơn sẽ tự bỏ qua bữa này để tránh tính thừa nguyên liệu.': {
    en: 'Got it! Enjoy your meal. Today’s meal plan will skip this slot automatically to avoid counting extra ingredients.',
    ja: '了解しました！おいしいお食事を。本日の献立ではこの食事を自動的にスキップします。'
  },
  'Tên món ăn': { en: 'Dish name', ja: '料理名' },
  'Ví dụ: Trứng chiên hành': { en: 'e.g. Scallion omelet', ja: '例：ネギ入り卵焼き' },
  'Loại món': { en: 'Category', ja: '料理の種類' },
  'Phút nấu': { en: 'Cook time (min)', ja: '調理時間（分）' },
  'Nguyên liệu cần': { en: 'Required ingredients', ja: '必要な食材' },
  '+ Thêm nguyên liệu': { en: '+ Add ingredient', ja: '+ 食材を追加' },
  'Cách làm (mỗi dòng 1 bước)': { en: 'Instructions (1 step per line)', ja: '作り方（1行に1ステップ）' },
  'Lưu món của tôi': { en: 'Save my dish', ja: 'マイレシピを保存' },
  'Bắt đầu nấu': { en: 'Start cooking', ja: '調理スタート' },
  'Tạm dừng': { en: 'Pause', ja: '一時停止' },
  'Đặt lại': { en: 'Reset', ja: 'リセット' },
  'Đã hết giờ nấu!': { en: 'Cooking time is up!', ja: 'タイマー終了！' },
  'Nhập tên hoặc biệt danh...': { en: 'Enter your name or nickname...', ja: 'お名前またはニックネームを入力...' },
  'Đóng': { en: 'Close', ja: '閉じる' },
  'MiauCook nhắc hạn dùng': { en: 'MiauCook Expiry Reminder', ja: 'MiauCook 賞味期限リマインダー' },
  'Mèo Méo nhắc nè: {name} sắp hết hạn rồi!': {
    en: 'Meo Meo reminds you: {name} is expiring soon!',
    ja: 'ミャオのお知らせ：{name}の期限が近づいています！'
  },
  'Đang kiểm tra quyền thông báo...': {
    en: 'Checking notification permissions...',
    ja: '通知権限を確認中...'
  },
  'Đã bật thông báo hệ thống & hẹn giờ nhắc hạn.': {
    en: 'System notifications & expiry reminders are enabled.',
    ja: 'システム通知と期限リマインダーが有効です。'
  },
  'Trên iPhone: bấm Chia sẻ → Thêm vào Màn hình chính rồi mở app từ icon để bật thông báo hệ thống (thông báo trong app vẫn chạy).': {
    en: 'On iPhone: tap Share → Add to Home Screen, then open the app from its icon to enable system notifications (in-app alerts still work).',
    ja: 'iPhoneの場合：「共有」→「ホーム画面に追加」からアイコンで開くとシステム通知が有効になります（アプリ内通知は動作します）。'
  },
  'Trình duyệt đang chặn thông báo hệ thống — hãy mở khóa quyền trong Cài đặt trang web (banner trong app vẫn hoạt động).': {
    en: 'System notifications are blocked by your browser — enable permission in Site Settings (in-app banners still work).',
    ja: 'ブラウザでシステム通知がブロックされています。サイト設定で許可してください（アプリ内バナーは動作します）。'
  },
  'Bấm bật nhắc nhở hoặc Gửi thử thông báo để cấp quyền hiển thị thông báo trên máy.': {
    en: 'Enable reminders or tap Send test notification to grant device notification permission.',
    ja: 'リマインダーを有効にするか「テスト通知を送信」を押して通知を許可してください。'
  },
  // Chi tiết món & Chế độ nấu
  'Theo công thức': { en: 'By recipe', ja: 'レシピ通り' },
  'Theo tủ lạnh có': { en: 'By fridge stock', ja: '冷蔵庫の在庫で' },
  'Thay thế:': { en: 'Substitutes:', ja: '代用食材：' },
  'Lưu món yêu thích': { en: 'Save favorite recipe', ja: 'お気に入りに保存' },
  'Chạy lại': { en: 'Restart', ja: 'やり直す' },
  'Chọn điểm bán gần bạn trên Google Maps:': {
    en: 'Choose a store near you on Google Maps:',
    ja: 'Googleマップで近くのお店を選ぶ：'
  },
  'Chưa hỗ trợ GPS — chọn cửa hàng bên dưới.': {
    en: 'GPS not supported — choose a store below.',
    ja: 'GPS非対応です。下のお店を選択してください。'
  },
  'Đã có vị trí GPS — chọn cửa hàng gần bạn.': {
    en: 'GPS location ready — choose a store near you.',
    ja: 'GPS取得済み — 近くのお店を選択してください。'
  },
  'Đang lấy vị trí GPS...': { en: 'Getting GPS location...', ja: 'GPS位置情報を取得中...' },
  'Món ăn đã hoàn tất! Chúc bạn có bữa ăn thật ngon miệng.': {
    en: 'Dish completed! Enjoy your delicious meal.',
    ja: '料理が完成しました！おいしく召し上がれ。'
  },
  'MiauCook - Hết giờ nấu!': { en: 'MiauCook - Time is up!', ja: 'MiauCook - タイマー終了！' },
  'Gợi ý từ những nguyên liệu bạn đang có trong tủ': {
    en: 'Suggested from ingredients already in your fridge',
    ja: '冷蔵庫にある食材からのおすすめ'
  },
  // Trang chủ, Thời tiết, Đơn vị, Biểu mẫu, Hồ sơ, Cài đặt PWA
  'Dành cho bữa sáng nay': { en: 'For this morning’s breakfast', ja: '今朝の朝食におすすめ' },
  'Dành cho bữa trưa nay': { en: 'For today’s lunch', ja: '今日の昼食におすすめ' },
  'Dành cho bữa tối nay': { en: 'For tonight’s dinner', ja: '今夜の夕食におすすめ' },
  'Thời tiết ngoại tuyến': { en: 'Weather offline', ja: '天気オフライン' },
  'Món ngon mỗi ngày': { en: 'Delicious dishes every day', ja: '毎日のおいしい一皿' },
  'Gợi ý phù hợp nhất cho bạn': { en: 'Best suggestion for you', ja: 'あなたにぴったりの提案' },
  'Chuỗi tạm dừng': { en: 'Streak paused', ja: '連続記録一時停止' },
  'Hết hạn hôm nay': { en: 'Expires today', ja: '本日まで' },
  'Tép': { en: 'Clove', ja: '片' },
  'Cây': { en: 'Stalk', ja: '本' },
  'Hộp': { en: 'Box', ja: '箱' },
  'Cái': { en: 'Piece', ja: '個' },
  'Viên': { en: 'Piece', ja: '個' },
  'Khúc': { en: 'Cut', ja: '切れ' },
  'Vui lòng chọn hoặc nhập tên nguyên liệu.': {
    en: 'Please select or enter an ingredient name.',
    ja: '食材名を選択または入力してください。'
  },
  'Xóa nguyên liệu này khỏi tủ lạnh?': {
    en: 'Remove this ingredient from the fridge?',
    ja: 'この食材を冷蔵庫から削除しますか？'
  },
  'Chọn ngày': { en: 'Pick a date', ja: '日付を選択' },
  'Chọn ngày (tự tính nếu để trống)': {
    en: 'Pick a date (auto-estimated if blank)',
    ja: '日付を選択（空欄なら自動計算）'
  },
  'MiauCook trên màn hình chính': { en: 'MiauCook on Home Screen', ja: 'ホーム画面にMiauCook' },
  'Mở nhanh hơn & dùng được cả khi offline': {
    en: 'Open faster & works offline',
    ja: 'すぐ開けてオフラインでも使えます'
  },
  'Thêm MiauCook vào MH chính': { en: 'Add MiauCook to Home Screen', ja: 'ホーム画面に追加' },
  'Bấm Chia sẻ (⎋) → Thêm vào MH chính': {
    en: 'Tap Share (⎋) → Add to Home Screen',
    ja: '「共有」(⎋) →「ホーム画面に追加」'
  },
  'Nhạc nền: Đang bật (bấm để tắt)': {
    en: 'Background music: On (tap to mute)',
    ja: 'BGM：オン（タップでオフ）'
  },
  'Nhạc nền: Đang tắt (bấm để bật)': {
    en: 'Background music: Off (tap to play)',
    ja: 'BGM：オフ（タップでオン）'
  },
  'Hẹn gặp lại bạn!': { en: 'See you soon!', ja: 'またお会いしましょう！' },
  'Bạn có thể đóng cửa sổ hoặc ứng dụng này ngay bây giờ.': {
    en: 'You can close this window or app now.',
    ja: 'このウィンドウまたはアプリを閉じても大丈夫です。'
  },
  // Thực đơn, Đi chợ, Tổng kết, Tài khoản
  'Khóa món': { en: 'Lock dish', ja: '料理を固定' },
  'Bạn đã có đủ nguyên liệu trong tủ!': {
    en: 'You already have all ingredients in your fridge!',
    ja: '冷蔵庫に必要な食材がすべて揃っています！'
  },
  'Hãy tick chọn các món bạn đã mua ở bảng trên trước nhé.': {
    en: 'Please check off the items you bought in the list above first.',
    ja: '上のリストで購入した食材にチェックを入れてください。'
  },
  'Đang thêm vào tủ...': { en: 'Adding to fridge...', ja: '冷蔵庫に追加中...' },
  'Nghỉ': { en: 'Rest', ja: '休み' },
  'Giải thích cách tính tỷ lệ không lãng phí': {
    en: 'How zero-waste rate is calculated',
    ja: '食品ロス削減率の計算方法'
  },
  'Xem cách tính tỷ lệ không lãng phí': {
    en: 'View zero-waste rate formula',
    ja: '食品ロス削減率の計算を見る'
  },
  'Giải thích cách ước tính tiền tiết kiệm': {
    en: 'How estimated savings are calculated',
    ja: '節約額の推定方法'
  },
  'Xem giải thích': { en: 'View explanation', ja: '説明を見る' },
  'Đăng nhập / Đồng bộ': { en: 'Sign in / Sync', ja: 'ログイン / 同期' },
  'Đã kết nối': { en: 'Connected', ja: '接続済み' },
  'Đang dùng thử trên máy. Điền firebaseConfig để bật đồng bộ.': {
    en: 'Using local guest mode. Configure firebaseConfig to enable sync.',
    ja: 'ローカル試用中です。同期するにはfirebaseConfigを設定してください。'
  },
  'Đang đồng bộ...': { en: 'Syncing...', ja: '同期中...' },
  'Đã đồng bộ ✓': { en: 'Synced ✓', ja: '同期完了 ✓' },
  'Thử lại': { en: 'Retry', ja: '再試行' },
  'Đang kết nối Google...': { en: 'Connecting to Google...', ja: 'Googleに接続中...' },
  'Đăng nhập & đồng bộ thành công!': {
    en: 'Signed in & synced successfully!',
    ja: 'ログインと同期が完了しました！'
  },
  'Đăng nhập Google thất bại.': { en: 'Google sign-in failed.', ja: 'Googleログインに失敗しました。' },
  'Mật khẩu nhập lại chưa khớp.': { en: 'Passwords do not match.', ja: 'パスワードが一致しません。' },
  'Đang xử lý...': { en: 'Processing...', ja: '処理中...' },
  'Xác thực thất bại.': { en: 'Authentication failed.', ja: '認証に失敗しました。' },
  // Tên avatar hồ sơ
  'Cún': { en: 'Puppy', ja: '子犬' },
  'Cừu': { en: 'Sheep', ja: 'ひつじ' },
  'Mèo nĩa thìa': { en: 'Cat with fork & spoon', ja: 'フォーク＆スプーン猫' },
  'Mèo thả tim': { en: 'Heart cat', ja: 'ハート猫' },
  'Mèo ló đầu': { en: 'Peeking cat', ja: 'ひょっこり猫' },
  'Mèo ngủ gật': { en: 'Sleepy cat', ja: 'おねむ猫' },
  'Mèo kính râm': { en: 'Sunglasses cat', ja: 'サングラス猫' },
  'Mèo mũ ếch': { en: 'Frog-hood cat', ja: 'カエル帽子猫' },
  'Mèo trà sữa': { en: 'Boba cat', ja: 'タピオカ猫' },
  'Mèo phù thủy': { en: 'Witch cat', ja: '魔女猫' },
  'Mèo trong cốc': { en: 'Teacup cat', ja: 'カップ猫' },
  'Mèo ôm cá': { en: 'Fish-hugging cat', ja: 'お魚抱っこ猫' },
  'Mèo vương miện': { en: 'Crown cat', ja: '王冠猫' },
  'Mèo nghe nhạc': { en: 'Music cat', ja: '音楽猫' },
  'Mèo áo hoodie': { en: 'Hoodie cat', ja: 'パーカー猫' },
  'Không tìm thấy công thức phù hợp. Thử từ khóa khác nhé.': {
    en: 'No matching recipes found. Try another keyword!',
    ja: '該当するレシピが見つかりません。別のキーワードをお試しください。'
  },
  'Bước 1: Sơ chế nguyên liệu... Bước 2: Chế biến và thưởng thức.': {
    en: 'Step 1: Prep ingredients...\nStep 2: Cook and enjoy.',
    ja: 'ステップ1：下ごしらえ...\nステップ2：調理して出来上がり。'
  },
  'Thơm (Dứa)': { en: 'Pineapple', ja: 'パイナップル' },
  'Để trống để tự tính theo hạn bảo quản chuẩn': {
    en: 'Leave blank to auto-estimate standard shelf life',
    ja: '空欄で標準の保存期限を自動計算'
  },
  'Đây là đồ ăn thừa (chỉ cảnh báo hạn dùng)': {
    en: 'This is a leftover (expiry alert only)',
    ja: '残り物（期限通知のみ）'
  },
  'Chọn ảnh đại diện': { en: 'Choose Avatar', ja: 'アバターを選択' },
  'Chọn một biểu tượng mặc định của MiauCook': {
    en: 'Pick a default MiauCook icon',
    ja: 'MiauCookのデフォルトアイコンを選択'
  },
  'Miau': { en: 'Miau', ja: 'ミャオ' },
  'Mèo': { en: 'Cat', ja: '猫' },
  'Mèo đầu bếp': { en: 'Chef cat', ja: 'コック猫' },
  'Chim': { en: 'Bird', ja: 'ことり' },
  'Gấu trúc': { en: 'Panda', ja: 'パンダ' },
  'Thỏ': { en: 'Bunny', ja: 'うさぎ' },
  'Khủng Long': { en: 'Dino', ja: 'きょうりゅう' },
  'Bird': { en: 'Bird', ja: 'ことり' },
  'Panda': { en: 'Panda', ja: 'パンダ' },
  'Bunny': { en: 'Bunny', ja: 'うさぎ' },
  'Dino': { en: 'Dino', ja: 'きょうりゅう' },
  'Shiba': { en: 'Shiba', ja: '柴犬' },
  'Hamster': { en: 'Hamster', ja: 'ハムスター' },
  'Mèo ngại ngùng': { en: 'Shy cat', ja: '照れ猫' },
  'Mèo cà rốt': { en: 'Carrot cat', ja: 'にんじん猫' },
  'Mèo gà con': { en: 'Chick cat', ja: 'ひよこ猫' },
  'Mèo trong hộp': { en: 'Box cat', ja: '箱入り猫' },
  'Mèo cài hoa': { en: 'Flower cat', ja: 'お花猫' },
  'Mèo nằm lười': { en: 'Lazy cat', ja: 'ごろ寝猫' },
  'Mèo mầm cây': { en: 'Sprout cat', ja: 'ふたば猫' },
  'Bách Hóa Xanh': { en: 'Bach Hoa Xanh', ja: 'Bach Hoa Xanh' },
  'Khát vọng 20 - UIT': { en: 'Aspiration 20 - UIT', ja: '希望 20 - UIT' },
  'Piano Nấu Ăn Nhẹ Nhàng': { en: 'Gentle Cooking Piano', ja: 'やさしいクッキングピアノ' },
  'Piano Thư Giãn': { en: 'Relaxing Piano', ja: 'リラックスピアノ' },
  'Cafe Jazz Ấm Cúng': { en: 'Cozy Cafe Jazz', ja: 'ほっこりカフェジャズ' },
  'Còn lâu': { en: 'Long shelf life', ja: '日持ち良好' },
  'Rau củ': { en: 'Vegetables', ja: '野菜' },
  'Thịt': { en: 'Meat', ja: '肉' },
  'Trứng': { en: 'Eggs', ja: '卵' },
  'Hải sản': { en: 'Seafood', ja: '魚介類' },
  'Khác': { en: 'Other', ja: 'その他' },
  'Nấm': { en: 'Mushrooms', ja: 'きのこ' },
  'Đồ khô': { en: 'Dry goods', ja: '乾物' },
  'Hạt': { en: 'Nuts & seeds', ja: 'ナッツ・豆' },
  'Chọn một món thay thế': { en: 'Choose a replacement dish', ja: '代わりの料理を選択' },
  'Đã khóa': { en: 'Locked', ja: '固定済み' },
  'Chúc bạn ăn ngon miệng!': { en: 'Enjoy your meal!', ja: '召し上がれ！' },
  'Tiền tiết kiệm': { en: 'Money saved', ja: '節約額' },
  'Calo trung bình': { en: 'Average calories', ja: '平均カロリー' },
  'Chọn': { en: 'Choose', ja: '選択' },
  'Cài ứng dụng': { en: 'Install', ja: 'インストール' }
};

const UNIT_TRANS = {
  quả: { en: 'pcs', ja: '個' },
  củ: { en: 'bulb', ja: '個' },
  tép: { en: 'cloves', ja: '片' },
  con: { en: 'pcs', ja: '匹' },
  bó: { en: 'bunch', ja: '束' },
  bắp: { en: 'head', ja: '株' },
  gói: { en: 'pack', ja: '袋' },
  hũ: { en: 'jar', ja: '瓶' },
  nhánh: { en: 'sprig', ja: '本' },
  trái: { en: 'pcs', ja: '個' },
  miếng: { en: 'slice', ja: '切れ' },
  phần: { en: 'serving', ja: '人分' },
  cây: { en: 'stalk', ja: '本' },
  hộp: { en: 'box', ja: '箱' },
  lon: { en: 'can', ja: '缶' },
  ổ: { en: 'loaf', ja: '本' },
  chiếc: { en: 'pcs', ja: '個' },
  cái: { en: 'pcs', ja: '個' },
  viên: { en: 'pcs', ja: '個' },
  bông: { en: 'head', ja: '株' },
  khúc: { en: 'cut', ja: '切れ' }
};

for (const [dictKey, viText] of Object.entries(DICT.vi)) {
  if (viText && !PHRASES[viText]) {
    PHRASES[viText] = {
      en: DICT.en[dictKey] || viText,
      ja: DICT.ja[dictKey] || viText
    };
  }
}

for (const [unitVi, unitTrans] of Object.entries(UNIT_TRANS)) {
  const capVi = unitVi.charAt(0).toUpperCase() + unitVi.slice(1);
  if (!PHRASES[unitVi]) {
    PHRASES[unitVi] = { en: unitTrans.en, ja: unitTrans.ja };
  }
  if (!PHRASES[capVi]) {
    const capEn = unitTrans.en ? unitTrans.en.charAt(0).toUpperCase() + unitTrans.en.slice(1) : capVi;
    PHRASES[capVi] = { en: capEn, ja: unitTrans.ja };
  }
}

const PHRASES_LOWER = new Map(
  Object.entries(PHRASES).map(([k, v]) => [k.toLowerCase(), v])
);

const REVERSE_TO_VI = new Map();
for (const [viKey, trans] of Object.entries(PHRASES)) {
  if (trans.en) REVERSE_TO_VI.set(trans.en.toLowerCase(), viKey);
  if (trans.ja) REVERSE_TO_VI.set(trans.ja.toLowerCase(), viKey);
}


const PATTERN_RULES = [
  
  
  // Rule: "X/Y batches saved · Saved ~Zđ" -> EN: "VND", JA: "ベトナムドン"
  {
    re: /^(\d+)\s*\/\s*(\d+)\s*batches\s+saved\s*[·•·]\s*Saved\s*(~|≈|約)?\s*([+-]?\s*[\d.,]+(?:\s*[kK])?)\s*(?:đ|vnd)\s*$/i,
    replace: (_, savedCount, totalCount, prefix = '', amount = '') => {
      const cleanAmt = String(amount).replace(/\s+/g, '');
      const hasApprox = Boolean(prefix && prefix.trim());
      return {
        en: `${savedCount}/${totalCount} batches saved · Saved ${hasApprox ? '~' : ''}${cleanAmt} VND`,
        ja: `${savedCount}/${totalCount}バッチ保存済み · ${hasApprox ? '約' : ''}${cleanAmt}ベトナムドン節約`
      };
    }
  },
  {
    re: /^Còn (\d+) ngày$/,
    en: m => `${m[1]} days left`,
    ja: m => `あと${m[1]}日`
  },
  {
    re: /^Quá hạn (\d+) ngày$/,
    en: m => `${m[1]}d overdue`,
    ja: m => `${m[1]}日超過`
  },
  {
    re: /^(\d+) nguyên liệu · (\d+) sắp hết hạn(?: · (\d+) quá hạn)?$/,
    en: m => `${m[1]} items · ${m[2]} expiring soon${m[3] ? ` · ${m[3]} expired` : ''}`,
    ja: m => `食材${m[1]}件 · まもなく期限${m[2]}件${m[3] ? ` · 期限切れ${m[3]}件` : ''}`
  },
  
  {
    re: /^GỢI Ý (\d+)$/,
    en: m => `IDEA ${m[1]}`,
    ja: m => `おすすめ ${m[1]}`
  },
  {
    re: /^GỢI Ý (BỮA \S+)$/,
    en: m => `MEAL IDEA · ${trName(m[1], 'en').toUpperCase()}`,
    ja: () => '今日の食事おすすめ'
  },
  {
    re: /^(\d+)\/(\d+) lô cứu được · Tiết kiệm (.+)$/,
    en: m => `${m[1]}/${m[2]} batches saved · Saved ${m[3]}`,
    ja: m => `救った食材 ${m[1]}/${m[2]}件 · 節約 ${m[3]}`
  },

  
  // Rule 1: Tiền tệ có chữ "đ" / "VND" (ví dụ: ~0đ, 15.000đ, +25,000 đ, ~10k đ) -> EN: VND, JA: ベトナムドン
  {
    re: /^(~|≈|khoảng\s*|約)?\s*([+-]?\s*[\d.,]+(?:\s*[kK])?)\s*(?:đ|vnd)\s*$/i,
    replace: (match, prefix = '', amount = '') => {
      const cleanAmt = String(amount).replace(/\s+/g, '');
      const hasApprox = Boolean(prefix && prefix.trim());
      return {
        en: `${hasApprox ? '~' : ''}${cleanAmt} VND`,
        ja: `${hasApprox ? '約' : ''}${cleanAmt}ベトナムドン`
      };
    }
  },

  // Rule 2: Dòng "Ăn kèm: ..." (có số lượng/người/kcal động)
  {
    re: /^Ăn kèm:\s*(.+?)\s*\(([^()]*?)\s*g\/người\s*[·•·]\s*cơm tính cứng\s*(\d+)\s*kcal\)\s*$/i,
    replace: (_, sideName, gramsPerPerson, kcal) => {
      const side = String(sideName || '').trim();
      const g = String(gramsPerPerson || '').trim();
      const sideLower = side.toLowerCase();

      const sideEn = sideLower.includes('gạo tẻ') ? 'Plain rice' : side;
      const sideJa = sideLower.includes('gạo tẻ') ? 'うるち米' : side;

      return {
        en: `Side dish: ${sideEn} (${g} g/person · cooked as firm rice ${kcal} kcal)`,
        ja: `付け合わせ：${sideJa}（${g} g/人 · 硬め炊きご飯 ${kcal} kcal）`
      };
    }
  },
  {
    re: /^(.+) kcal\/ngày$/,
    en: m => `${m[1]} kcal/day`,
    ja: m => `${m[1]} kcal/日`
  },
  {
    re: /^(Bữa sáng|Bữa trưa|Bữa tối)\s*·\s*(.+)$/,
    en: m => `${m[1] === 'Bữa sáng' ? 'Breakfast' : m[1] === 'Bữa trưa' ? 'Lunch' : 'Dinner'} · ${m[2]}`,
    ja: m => `${m[1] === 'Bữa sáng' ? '朝食' : m[1] === 'Bữa trưa' ? '昼食' : '夕食'} · ${m[2]}`
  },
  {
    re: /^(Trời mát mẻ|Trời nắng|Trời mưa|Trời lạnh|Trời nóng|Trời ẩm)\s*·\s*(.+)$/,
    en: m => `${trName(m[1], 'en')} · ${m[2]}`,
    ja: m => `${trName(m[1], 'ja')} · ${m[2]}`
  },
  {
    re: /^Cần mua\s+(\d+)\s+món:\s*(.+?)(\s*\(\+\d+\s+món\))?$/,
    en: m => `Buy ${m[1]} items: ${trList(m[2], 'en')}${m[3] ? m[3].replace('món', 'more') : ''}`,
    ja: m => `${m[1]}品を購入：${trList(m[2], 'ja')}${m[3] ? m[3].replace('món', '品') : ''}`
  },
  {
    re: /^(\d+)\s+phút\s*·\s*Phần bạn:\s*(.+?)\s*\(cả món\s+(.+?)\)\s*·\s*(Dễ|Trung bình|Khó)$/i,
    en: m => {
      const diff = m[4] === 'Dễ' ? 'Easy' : m[4] === 'Trung bình' ? 'Medium' : 'Hard';
      return `${m[1]} min · Your share: ${m[2]} (total ${m[3]}) · ${diff}`;
    },
    ja: m => {
      const diff = m[4] === 'Dễ' ? '簡単' : m[4] === 'Trung bình' ? '普通' : '難しい';
      return `${m[1]}分 · あなたの分: ${m[2]} (全体 ${m[3]}) · ${diff}`;
    }
  },
  {
    re: /^(\d+)\s+người$/,
    en: m => `${m[1]} ${Number(m[1]) > 1 ? 'people' : 'person'}`,
    ja: m => `${m[1]}人`
  },
  {
    re: /^Tháng (\d{1,2})\/(\d{4})$/,
    en: m => `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[1]) - 1] || m[1]} ${m[2]}`,
    ja: m => `${m[2]}年${m[1]}月`
  },
  {
    re: /^Mèo Méo nhắc nè:\s*(.+?)\s+sắp hết hạn rồi(?:,\s*nấu ngay nha)?!$/,
    en: m => `Meo Meo reminds you: ${trList(m[1], 'en')} is expiring soon, cook it now!`,
    ja: m => `ミャオのお知らせ：${m[1].split(',').map(p => trName(p, 'ja')).join('、')}の期限が近づいています、今すぐ使いましょう！`
  },
  {
    re: /^(Hết hạn|Sắp hết hạn|Dùng sớm|Còn lâu)\s*✕$/,
    en: m => `${trName(m[1], 'en')} ✕`,
    ja: m => `${trName(m[1], 'ja')} ✕`
  },
  {
    re: /^(Dùng \d+ nguyên liệu sắp hết hạn|Có sẵn \d+ nguyên liệu|Hợp bữa (?:sáng|trưa|tối))\s*·\s*(\d+)\s*phút\s*·\s*(\d+)\s*kcal$/,
    en: m => `${translateString(m[1], 'en')} · ${m[2]} min · ${m[3]} kcal`,
    ja: m => `${translateString(m[1], 'ja')} · ${m[2]}分 · ${m[3]} kcal`
  },
  {
    re: /^(\d+)\/(\d+)\s+lô\s*·\s*(.+)$/,
    en: m => `${m[1]}/${m[2]} batches · ${m[3]}`,
    ja: m => `${m[1]}/${m[2]}件 · ${m[3]}`
  },
  {
    re: /^Gia vị:\s*(.+)$/,
    en: m => `Seasonings: ${trList(m[1], 'en')}`,
    ja: m => `調味料：${m[1].split(',').map(s => trName(s, 'ja')).join('、')}`
  },
  {
    re: /^Mẹo:\s*(.+)$/,
    en: m => `Tip: ${trName(m[1], 'en')}`,
    ja: m => `コツ：${trName(m[1], 'ja')}`
  },
  {
    re: /^Bước (\d+):\s*(.+)$/,
    en: m => `Step ${m[1]}: ${trName(m[2], 'en')}`,
    ja: m => `ステップ ${m[1]}：${trName(m[2], 'ja')}`
  },
  {
    re: /^Nguyên liệu còn thiếu \((\d+)\)$/,
    en: m => `Missing ingredients (${m[1]})`,
    ja: m => `不足している食材 (${m[1]})`
  },
  {
    re: /^([^\(]+\([^)]+\)(?:,\s*[^\(]+\([^)]+\))*)$/,
    en: m => m[1].split(',').map(seg => {
      const p = seg.trim().match(/^(.+?)\s*\(([^)]+)\)$/);
      if (!p) return seg.trim();
      const amtMatch = p[2].trim().match(/^([\d.,]+)\s+([^\d\s]+)$/);
      const amtText = amtMatch ? `${amtMatch[1]} ${UNIT_TRANS[amtMatch[2].toLowerCase()]?.en || amtMatch[2]}` : p[2];
      return `${trName(p[1], 'en')} (${amtText})`;
    }).join(', '),
    ja: m => m[1].split(',').map(seg => {
      const p = seg.trim().match(/^(.+?)\s*\(([^)]+)\)$/);
      if (!p) return seg.trim();
      const amtMatch = p[2].trim().match(/^([\d.,]+)\s+([^\d\s]+)$/);
      const amtText = amtMatch ? `${amtMatch[1]} ${UNIT_TRANS[amtMatch[2].toLowerCase()]?.ja || amtMatch[2]}` : p[2];
      return `${trName(p[1], 'ja')} (${amtText})`;
    }).join(', ')
  },
  {
    re: /^\/\s*mục tiêu\s+(.+)$/i,
    en: m => `/ target ${m[1]}`,
    ja: m => `/ 目標 ${m[1]}`
  },
  {
    re: /^Mục tiêu\s+(.+)$/,
    en: m => `Target ${m[1]}`,
    ja: m => `目標 ${m[1]}`
  },
  {
    re: /^(\d+)\s+phút\s*·\s*Nấu\s+(\d+)\s+người\s*·\s*Phần bạn:\s*(.+)$/,
    en: m => `${m[1]} min · ${m[2]} servings · Your share: ${m[3]}`,
    ja: m => `${m[1]}分 · ${m[2]}人分 · あなたの分: ${m[3]}`
  },
  {
    re: /^(\d+)\s+phút\s*·\s*(\d+)\s+kcal\/người$/,
    en: m => `${m[1]} min · ${m[2]} kcal/person`,
    ja: m => `${m[1]}分 · ${m[2]} kcal/人`
  },
  {
    re: /^Ăn kèm:\s*(.+?)\s*\(([^/]+)\/người\s*·\s*cơm tính cứng\s*(\d+)\s*kcal\)$/,
    en: m => `Side: ${trName(m[1], 'en')} (${m[2]}/person · rice ${m[3]} kcal)`,
    ja: m => `付け合わせ：${trName(m[1], 'ja')} (${m[2]}/人 · ご飯固定 ${m[3]} kcal)`
  },
  {
    re: /^Cần mua (\d+) món(.*)$/,
    en: m => `Buy ${m[1]} items${m[2].replace('· ước tính', '· est.')}`,
    ja: m => `${m[1]}品を購入${m[2].replace('· ước tính', '· 推定')}`
  },
  {
    re: /^Chuỗi (\d+) tuần liên tiếp$/,
    en: m => `${m[1]}-week streak`,
    ja: m => `${m[1]}週間連続達成`
  },
  {
    re: /^Đã bảo lưu chuỗi \((\d+) tuần\)$/,
    en: m => `Streak saved (${m[1]} weeks)`,
    ja: m => `記録を保護しました（${m[1]}週）`
  },
  {
    re: /^Thấp hơn mục tiêu (.+) kcal$/,
    en: m => `${m[1]} kcal below target`,
    ja: m => `目標より ${m[1]} kcal 下回っています`
  },
  {
    re: /^Cao hơn mục tiêu (.+) kcal$/,
    en: m => `${m[1]} kcal above target`,
    ja: m => `目標より ${m[1]} kcal 上回っています`
  },
  {
    re: /^(\d+)\/(\d+) lô · Tiết kiệm (.+)$/,
    en: m => `${m[1]}/${m[2]} batches · Saved ${m[3]}`,
    ja: m => `${m[1]}/${m[2]}件 · 節約 ${m[3]}`
  },
  {
    re: /^Chuỗi (\d+) tuần$/,
    en: m => `${m[1]}-week streak`,
    ja: m => `${m[1]}週連続`
  },
  {
    re: /^TDEE:\s*(.+?)\s*·\s*(Giảm cân|Giữ cân|Tăng cân)$/,
    en: m => `TDEE: ${m[1]} · ${trName(m[2], 'en')}`,
    ja: m => `TDEE: ${m[1]} · ${trName(m[2], 'ja')}`
  },
  {
    re: /^Ăn kèm:\s*(.+?)\s*\((.+?)\/người\s*·\s*cơm tính cứng\s*(\d+\s*kcal)\)$/,
    en: m => `Side: ${trName(m[1], 'en')} (${m[2]}/person · rice ~${m[3]})`,
    ja: m => `付け合わせ: ${trName(m[1], 'ja')} (${m[2]}/人 · ご飯 約${m[3]})`
  },
  {
    re: /^(Trời nắng nóng|Trời mát mẻ|Trời mưa|Trời se lạnh)\s*·\s*(.+)$/,
    en: m => `${trName(m[1], 'en')} · ${m[2]}`,
    ja: m => `${trName(m[1], 'ja')} · ${m[2]}`
  },
  {
    re: /^Ước tính\s*·\s*cứu (\d+) lô nhờ gợi ý$/,
    en: m => `Estimated · ${m[1]} batches saved via suggestions`,
    ja: m => `推定 · おすすめで${m[1]}件節約`
  },
  {
    re: /^(\d+) món$/,
    en: m => `${m[1]} dishes`,
    ja: m => `${m[1]}品`
  },
  {
    re: /^(\d+) phút$/,
    en: m => `${m[1]} min`,
    ja: m => `${m[1]}分`
  },
  {
    re: /^(\d+) kcal\/người$/,
    en: m => `${m[1]} kcal/serving`,
    ja: m => `${m[1]} kcal/人`
  },
  {
    re: /^Cả món (\d+) ÷ (\d+)$/,
    en: m => `Total ${m[1]} ÷ ${m[2]}`,
    ja: m => `全体 ${m[1]} ÷ ${m[2]}`
  },
  {
    re: /^Dùng ngay nguyên liệu:\s*(.+)$/,
    en: m => `Use now: ${trList(m[1], 'en')}`,
    ja: m => `今すぐ使う食材: ${m[1].split(',').map(p => trName(p, 'ja')).join('、')}`
  },
  {
    re: /^Đến giờ (.+?) rồi!$/,
    en: m => `It's time for ${trName(m[1], 'en')}!`,
    ja: m => `${trName(m[1], 'ja')}の時間ですよ！`
  },
  {
    re: /^(\d+) phút · (\d+) người ăn(.*)$/,
    en: m => `${m[1]} min · ${m[2]} servings${m[3].replace('Phần bạn:', 'Your share:').replace('/người', '/person')}`,
    ja: m => `${m[1]}分 · ${m[2]}人分${m[3].replace('Phần bạn:', 'あなたの分:').replace('/người', '/人')}`
  },
  {
    re: /^Có (\d+)\/(\d+) nguyên liệu$/,
    en: m => `${m[1]}/${m[2]} ingredients`,
    ja: m => `食材 ${m[1]}/${m[2]}`
  },
  {
    re: /^Đủ (\d+)\/(\d+) món$/,
    en: m => `${m[1]}/${m[2]} ready`,
    ja: m => `${m[1]}/${m[2]} 揃い`
  },
  {
    re: /^(\d+) công thức để tham khảo$/,
    en: m => `${m[1]} recipes available`,
    ja: m => `全${m[1]}品のレシピ`
  },
  {
    re: /^Hiển thị (\d+)\/(\d+) công thức$/,
    en: m => `Showing ${m[1]}/${m[2]} recipes`,
    ja: m => `${m[1]}/${m[2]}件を表示中`
  },
  {
    re: /^Đến giờ (Bữa sáng|Bữa trưa|Bữa tối) rồi!$/,
    en: m => `It's ${m[1] === 'Bữa sáng' ? 'Breakfast' : m[1] === 'Bữa trưa' ? 'Lunch' : 'Dinner'} time!`,
    ja: m => `${m[1] === 'Bữa sáng' ? '朝ごはん' : m[1] === 'Bữa trưa' ? '昼ごはん' : '夜ごはん'}の時間だよ！`
  },
  {
    re: /^Meo! Có (\d+) món quá hạn rồi, nhớ dọn tủ cho thơm tho nha!$/,
    en: m => `Meow! ${m[1]} expired items found, let's tidy up the fridge!`,
    ja: m => `ミャオ！期限切れが${m[1]}件あるよ、冷蔵庫を整理しよう！`
  },
  {
    re: /^Meow~ Có (\d+) món sắp hết hạn, nấu sớm cho đỡ lãng phí nhé!$/,
    en: m => `Meow~ ${m[1]} items expiring soon, cook them to avoid waste!`,
    ja: m => `ミャオ〜 まもなく期限の食材が${m[1]}件あるよ、早めに使おう！`
  },
  {
    re: /^Tủ đang có (\d+) nguyên liệu tươi ngon, cùng vào bếp với Mèo Méo nhé!$/,
    en: m => `${m[1]} fresh ingredients in your fridge, let's cook with Meo Meo!`,
    ja: m => `冷蔵庫に${m[1]}件の新鮮な食材があるよ、ミャオくんと料理しよう！`
  },
  {
    re: /^Đến giờ (bữa sáng|bữa trưa|bữa tối) rồi meo! Hay thử làm "(.+)" xem sao\?$/,
    en: m => `Time for ${m[1] === 'bữa sáng' ? 'breakfast' : m[1] === 'bữa trưa' ? 'lunch' : 'dinner'}! Try "${trName(m[2], 'en')}"?`,
    ja: m => `そろそろ食事の時間だよ！「${trName(m[2], 'ja')}」を作ってみない？`
  },
  {
    re: /^Dùng (.+) sắp hết hạn$/,
    en: m => `Uses expiring ${trName(m[1], 'en')}`,
    ja: m => `期限近い${trName(m[1], 'ja')}を活用`
  },
  {
    re: /^Hợp (bữa sáng|bữa trưa|bữa tối)$/,
    en: m => `Great for ${m[1] === 'bữa sáng' ? 'breakfast' : m[1] === 'bữa trưa' ? 'lunch' : 'dinner'}`,
    ja: m => `${m[1] === 'bữa sáng' ? '朝食' : m[1] === 'bữa trưa' ? '昼食' : '夕食'}にぴったり`
  },
  {
    re: /^Có sẵn \((\d+)%\): (.+)$/,
    en: m => `In fridge (${m[1]}%): ${trList(m[2], 'en')}`,
    ja: m => `在庫あり (${m[1]}%): ${trList(m[2], 'ja')}`
  },
  {
    re: /^Cần thêm: (.+)$/,
    en: m => `Need: ${trList(m[1], 'en')}`,
    ja: m => `追加が必要: ${trList(m[1], 'ja')}`
  },
  {
    re: /^\(có ([\d.,]+)\s+([^)]+)\)$/,
    en: m => `(in stock: ${m[1]} ${trName(m[2], 'en')})`,
    ja: m => `(在庫 ${m[1]} ${trName(m[2], 'ja')})`
  },
  {
    re: /^Cần tối thiểu (\d+)% nguyên liệu trong tủ để bắt đầu nấu \(hiện tại: (\d+)%\)\.\s*Hãy tìm mua thêm hoặc chọn nguyên liệu thay thế\.$/,
    en: m => `At least ${m[1]}% of ingredients in your fridge are needed to start cooking (currently ${m[2]}%). Please buy more or pick a substitute.`,
    ja: m => `調理を始めるには冷蔵庫の食材が最低${m[1]}%必要です（現在 ${m[2]}%）。買い足すか代用食材を選んでください。`
  },
  {
    re: /^Ưu tiên (\d+) nguyên liệu sắp hết hạn của bạn$/,
    en: m => `Prioritizes ${m[1]} expiring ingredients in your fridge`,
    ja: m => `期限が近い${m[1]}つの食材を優先活用`
  },
  {
    re: /^(.+?)\s*·\s*Khớp (\d+)%$/,
    en: m => `${trName(m[1], 'en')} · ${m[2]}% match`,
    ja: m => `${trName(m[1], 'ja')} · 一致 ${m[2]}%`
  },
  {
    re: /^·\s*Phần bạn:\s*(\d+)\s*kcal$/,
    en: m => `· Your share: ${m[1]} kcal`,
    ja: m => `· あなたの分: ${m[1]} kcal`
  },
  {
    re: /^·\s*(\d+)\s*kcal\/người$/,
    en: m => `· ${m[1]} kcal/serving`,
    ja: m => `· ${m[1]} kcal/人`
  },
  {
    re: /^Có (\d+)\/(\d+) nguyên liệu$/,
    en: m => `${m[1]}/${m[2]} ingredients ready`,
    ja: m => `食材 ${m[1]}/${m[2]} 揃い`
  },
  {
    re: /^Bước (\d+):\s*(.+?)\s*\((\d+)\s*phút\)$/,
    en: m => `Step ${m[1]}: ${trName(m[2], 'en')} (${m[3]} min)`,
    ja: m => `ステップ ${m[1]}：${trName(m[2], 'ja')} (${m[3]}分)`
  },
  {
    re: /^(Hẹn giờ|Bấm giờ|Đặt)\s+(\d+)\s+phút$/,
    en: m => `${m[1] === 'Hẹn giờ' ? 'Set timer' : m[1] === 'Đặt' ? 'Set' : 'Timer'} ${m[2]} min`,
    ja: m => `${m[2]}分${m[1] === 'Đặt' ? 'セット' : 'タイマー'}`
  },
  {
    re: /^Đã hết giờ \((.+)\)!$/,
    en: m => `Time's up (${m[1]})!`,
    ja: m => `時間終了 (${m[1]})！`
  },
  {
    re: /^(.+?) đã hết thời gian hẹn giờ\. Chạm để kiểm tra ngay!$/,
    en: m => `${trName(m[1], 'en')} timer finished. Tap to check now!`,
    ja: m => `${trName(m[1], 'ja')}のタイマーが終了しました。タップして確認！`
  },
  {
    re: /^Đã tự động cập nhật tủ lạnh \(trừ (\d+) món, dùng hết (\d+) món\)\.$/,
    en: m => `Fridge updated automatically (${m[1]} deducted, ${m[2]} finished).`,
    ja: m => `冷蔵庫を自動更新しました（${m[1]}品減算、${m[2]}品使い切り）。`
  },
  {
    re: /^Dùng ngay nguyên liệu sắp hết hạn:\s*(.+)$/,
    en: m => `Use expiring ingredients now: ${trList(m[1], 'en')}`,
    ja: m => `期限間近の食材をすぐ使う：${m[1].split(',').map(p => trName(p, 'ja')).join('、')}`
  },
  {
    re: /^Phù hợp (\d+)% nguyên liệu trong tủ$/,
    en: m => `Matches ${m[1]}% of your fridge ingredients`,
    ja: m => `冷蔵庫の食材と${m[1]}%一致`
  },
  {
    re: /^(Bữa sáng|Bữa trưa|Bữa tối|Bữa ăn) xong xuôi rồi meo! Nghỉ ngơi xíu để bữa sau Mèo Méo gợi ý tiếp nha~$/,
    en: m => `${trName(m[1], 'en')} is all done! Take a rest and Meo Meo will suggest the next meal~`,
    ja: m => `${trName(m[1], 'ja')}お疲れさま！少し休んだらまた次の献立を提案するね〜`
  },
  {
    re: /^Đổi món cho bữa (.+)$/,
    en: m => `Swap dish for ${trName(m[1], 'en')}`,
    ja: m => `${trName(m[1], 'ja')}の料理を変更`
  },
  {
    re: /^Dùng (\d+) nguyên liệu sắp hết hạn$/,
    en: m => `Uses ${m[1]} expiring ingredients`,
    ja: m => `期限近い食材を${m[1]}品使用`
  },
  {
    re: /^Có sẵn (\d+) nguyên liệu$/,
    en: m => `${m[1]} ingredients in fridge`,
    ja: m => `冷蔵庫に${m[1]}品あり`
  },
  {
    re: /^\/\s*mục tiêu (.+) kcal$/,
    en: m => `/ target ${m[1]} kcal`,
    ja: m => `/ 目標 ${m[1]} kcal`
  },
  {
    re: /^·\s*ước tính ~(.+)$/,
    en: m => `· est. ~${m[1]}`,
    ja: m => `· 推定 ~${m[1]}`
  },
  {
    re: /^Đã mua \((\d+) món\) thì thêm vào tủ$/,
    en: m => `Bought (${m[1]} items) — add to fridge`,
    ja: m => `購入済み (${m[1]}品) を冷蔵庫に追加`
  },
  {
    re: /^Đã thêm (\d+) nguyên liệu vừa mua vào tủ lạnh!$/,
    en: m => `Added ${m[1]} purchased ingredients to your fridge!`,
    ja: m => `購入した食材${m[1]}品を冷蔵庫に追加しました！`
  },
  {
    re: /^Đã thêm (\d+) món; (\d+) món chưa thể lưu do dữ liệu đơn vị không hợp lệ\.$/,
    en: m => `Added ${m[1]} items; ${m[2]} items could not be saved due to invalid unit data.`,
    ja: m => `${m[1]}品追加しました（${m[2]}品は単位データ無効のため保存不可）。`
  },
  {
    re: /^Chuỗi (\d+) tuần liên tiếp$/,
    en: m => `${m[1]}-week streak`,
    ja: m => `${m[1]}週間連続達成`
  },
  {
    re: /^Đã bảo lưu chuỗi \((\d+) tuần\)$/,
    en: m => `Streak freeze used (${m[1]} weeks)`,
    ja: m => `連続記録を保護 (${m[1]}週間)`
  },
  {
    re: /^Thấp hơn mục tiêu (.+) kcal$/,
    en: m => `${m[1]} kcal below target`,
    ja: m => `目標より ${m[1]} kcal 少ない`
  },
  {
    re: /^Cao hơn mục tiêu (.+) kcal$/,
    en: m => `${m[1]} kcal above target`,
    ja: m => `目標より ${m[1]} kcal 多い`
  },
  {
    re: /^(\d+)\/(\d+) lô$/,
    en: m => `${m[1]}/${m[2]} batches`,
    ja: m => `${m[1]}/${m[2]}件`
  },
  {
    re: /^(\d+)%\s*·\s*(đạt mục tiêu|mục tiêu ≥ 80%)$/,
    en: m => `${m[1]}% · ${m[2] === 'đạt mục tiêu' ? 'goal met' : 'target ≥ 80%'}`,
    ja: m => `${m[1]}% · ${m[2] === 'đạt mục tiêu' ? '目標達成' : '目標 ≥ 80%'}`
  },
  {
    re: /^Tài khoản:\s*(.+)$/,
    en: m => `Account: ${m[1]}`,
    ja: m => `アカウント：${m[1]}`
  },
  {
    re: /^Hồ sơ của (.+)$/,
    en: m => `${m[1]}'s Profile`,
    ja: m => `${m[1]}のプロフィール`
  },
  {
    re: /^Đã đồng bộ (\d+) lịch nhắc lên Push Server\.$/,
    en: m => `Synced ${m[1]} reminders to Push Server.`,
    ja: m => `${m[1]}件のリマインダーをPushサーバーに同期しました。`
  },
  {
    re: /^Đã lập (\d+) lịch nhắc cục bộ \((.+)\)\.$/,
    en: m => `Scheduled ${m[1]} local reminders (${m[2]}).`,
    ja: m => `${m[1]}件のローカルリマインダーを設定しました。`
  },
  {
    re: /^Cần thêm: (.+)$/,
    en: m => `Need: ${trList(m[1], 'en')}`,
    ja: m => `不足: ${trList(m[1], 'ja')}`
  },
  {
    re: /^Nguyên liệu: (.+)$/,
    en: m => `Ingredients: ${trList(m[1], 'en')}`,
    ja: m => `材料: ${trList(m[1], 'ja')}`
  },
  {
    re: /^([\d.,]+)\s+(quả|củ|tép|con|bắp|bó|gói|hũ|nhánh|trái|miếng|phần|cây|hộp|lon|ổ|chiếc|cái|viên|bông|khúc)(.*)$/i,
    en: m => {
      const u = UNIT_TRANS[m[2].toLowerCase()]?.en || m[2];
      const tail = m[3].replace('· Đồ ăn thừa', '· Leftover').replace('· Thừa', '· Leftover');
      return `${m[1]} ${u}${tail}`;
    },
    ja: m => {
      const u = UNIT_TRANS[m[2].toLowerCase()]?.ja || m[2];
      const tail = m[3].replace('· Đồ ăn thừa', '· 残り物').replace('· Thừa', '· 残り物');
      return `${m[1]} ${u}${tail}`;
    }
  },
  {
    re: /^([\d.,]+\s*(?:g|kg|ml|l))\s*·\s*(Đồ ăn thừa|Thừa)$/i,
    en: m => `${m[1]} · Leftover`,
    ja: m => `${m[1]} · 残り物`
  },
  {
    re: /^Thiếu (.+)$/,
    en: m => `Need ${m[1]}`,
    ja: m => `不足 ${m[1]}`
  },
  {
    re: /^([^\(]+\([^)]+\)(?:,\s*[^\(]+\([^)]+\))*)$/,
    en: m => m[1].split(',').map(seg => {
      const p = seg.trim().match(/^(.+?)\s*\(([^)]+)\)$/);
      if (!p) return seg.trim();
      const amtMatch = p[2].trim().match(/^([\d.,]+)\s+([^\d\s]+)$/);
      const amtText = amtMatch ? `${amtMatch[1]} ${UNIT_TRANS[amtMatch[2].toLowerCase()]?.en || amtMatch[2]}` : p[2];
      return `${trName(p[1], 'en')} (${amtText})`;
    }).join(', '),
    ja: m => m[1].split(',').map(seg => {
      const p = seg.trim().match(/^(.+?)\s*\(([^)]+)\)$/);
      if (!p) return seg.trim();
      const amtMatch = p[2].trim().match(/^([\d.,]+)\s+([^\d\s]+)$/);
      const amtText = amtMatch ? `${amtMatch[1]} ${UNIT_TRANS[amtMatch[2].toLowerCase()]?.ja || amtMatch[2]}` : p[2];
      return `${trName(p[1], 'ja')} (${amtText})`;
    }).join(', ')
  }
];

function normalizeSearchText(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function trName(name, lang = getLanguage()) {
  const clean = String(name || '').trim();
  if (!clean || lang === 'vi') return clean;
  if (PHRASES[clean]?.[lang]) return PHRASES[clean][lang];
  const lower = PHRASES_LOWER.get(clean.toLowerCase());
  if (lower?.[lang]) return lower[lang];
  return clean;
}

export function matchSearchQuery(viLabel, query, extraLabels = []) {
  const q = normalizeSearchText(query);
  if (!q) return true;

  const terms = q.split(/\s+/).filter(Boolean);
  const clean = String(viLabel || '').trim();
  const entry =
    PHRASES[clean] || PHRASES_LOWER.get(clean.toLowerCase());

  const candidates = [
    clean,
    trName(clean, 'vi'),
    trName(clean, 'en'),
    trName(clean, 'ja'),
    entry?.vi,
    entry?.en,
    entry?.ja,
    ...extraLabels
  ]
    .flat()
    .filter(Boolean);

  return candidates.some(item => {
    const normItem = normalizeSearchText(item);
    if (!normItem) return false;
    return (
      normItem.includes(q) ||
      (terms.length > 1 && terms.every(term => normItem.includes(term)))
    );
  });
}


function trList(csv, lang) {
  return String(csv || '')
    .split(',')
    .map(part => trName(part, lang))
    .join(', ');
}

export function normalizeDishSearchText(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function collectDishCandidates(dish) {
  if (!dish || typeof dish !== 'object') return [];

  const viName = String(dish.name || dish.title || '').trim();
  const viCategory = String(dish.category || dish.mealType || '').trim();

  const ingredientList = Array.isArray(dish.ingredients)
    ? dish.ingredients
    : Array.isArray(dish.requiredIngredients)
      ? dish.requiredIngredients
      : [];

  const ingredientTexts = ingredientList.flatMap(ing => {
    const raw = typeof ing === 'string' ? ing : (ing?.name || ing?.ingredientName || '');
    const clean = String(raw).split('(')[0].trim();
    if (!clean) return [];
    return [
      raw,
      clean,
      trName(clean, 'vi'),
      trName(clean, 'en'),
      trName(clean, 'ja')
    ];
  });

  const tagTexts = Array.isArray(dish.tags)
    ? dish.tags.flatMap(tag => {
        const t = String(tag || '').trim();
        if (!t) return [];
        return [t, trName(t, 'vi'), trName(t, 'en'), trName(t, 'ja')];
      })
    : [];

  return [
    viName,
    dish.nameEn,
    dish.nameJa,
    trName(viName, 'vi'),
    trName(viName, 'en'),
    trName(viName, 'ja'),
    viCategory,
    trName(viCategory, 'vi'),
    trName(viCategory, 'en'),
    trName(viCategory, 'ja'),
    ...ingredientTexts,
    ...tagTexts
  ].filter(Boolean);
}



export function getLanguage() {
  try {
    if (typeof localStorage === 'undefined') return 'vi';
    const v = localStorage.getItem(LANG_STORAGE_KEY);
    return SUPPORTED_LANGUAGES.includes(v) ? v : 'vi';
  } catch {
    return 'vi';
  }
}

export function setLanguage(lang) {
  const safe = SUPPORTED_LANGUAGES.includes(lang) ? lang : 'vi';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LANG_STORAGE_KEY, safe);
    }
  } catch { }
  return safe;
}



export function t(key, lang = getLanguage()) {
  const pack = DICT[lang] || DICT.vi;
  return pack[key] || DICT.vi[key] || key;
}

export function toDisplayText(viText, lang = getLanguage()) {
  const clean = String(viText || '').trim();
  if (!clean || lang === 'vi') return clean;
  return translateString(clean, lang);
}

export function toCanonicalViText(text) {
  const clean = String(text || '').trim();
  if (!clean) return '';
  return REVERSE_TO_VI.get(clean.toLowerCase()) || clean;
}

function translateString(original, lang) {
  if (!original || lang === 'vi') return original;
  const leading = original.match(/^\s*/)?.[0] || '';
  const trailing = original.match(/\s*$/)?.[0] || '';
  const trimmed = original.trim().replace(/\s+/g, ' ');
  if (!trimmed) return original;

  if (PHRASES[trimmed]?.[lang]) {
    return `${leading}${PHRASES[trimmed][lang]}${trailing}`;
  }
  const lowerHit = PHRASES_LOWER.get(trimmed.toLowerCase());
  if (lowerHit?.[lang]) {
    return `${leading}${lowerHit[lang]}${trailing}`;
  }

  for (const rule of PATTERN_RULES) {
    const match = trimmed.match(rule.re);
    if (match && typeof rule[lang] === 'function') {
      const translated = rule[lang](match);
      if (translated && translated !== trimmed) {
        return `${leading}${translated}${trailing}`;
      }
    }
  }

  // Hỗ trợ chuỗi món ghép dạng "Món A + Món B" trong Thực đơn tuần
  if (trimmed.includes(' + ')) {
    const parts = trimmed.split(' + ').map(p => trName(p, lang));
    const joined = parts.join(' + ');
    if (joined !== trimmed) return `${leading}${joined}${trailing}`;
  }
  return original;
}

function translateElementSubtree(rootEl, lang) {
  if (!rootEl || typeof document === 'undefined' || typeof NodeFilter === 'undefined') return;
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const parentTag = node.parentElement?.tagName;
    if (parentTag === 'SCRIPT' || parentTag === 'STYLE') continue;
    if (node.parentElement?.closest('[data-no-i18n], .app-bgm-credits')) continue;
    const curVal = node.nodeValue || '';
    if (!curVal.trim()) continue;

    if (!originalTextMap.has(node)) {
      const trimmedCur = curVal.trim();
      const canonical = REVERSE_TO_VI.get(trimmedCur.toLowerCase());
      originalTextMap.set(node, canonical ? curVal.replace(trimmedCur, canonical) : curVal);
    } else {
      const trimmedCur = curVal.trim();
      const canonical = REVERSE_TO_VI.get(trimmedCur.toLowerCase());
      if (canonical) {
        originalTextMap.set(node, curVal.replace(trimmedCur, canonical));
      } else if (PHRASES[trimmedCur] || PHRASES_LOWER.has(trimmedCur.toLowerCase())) {
        originalTextMap.set(node, curVal);
      }
    }
    const orig = originalTextMap.get(node);
    const nextVal = lang === 'vi' ? orig : translateString(orig, lang);
    if (node.nodeValue !== nextVal) {
      node.nodeValue = nextVal;
    }
  }

  rootEl.querySelectorAll('[placeholder], [title], [aria-label]').forEach(el => {
    if (!originalAttrMap.has(el)) {
      originalAttrMap.set(el, {
        placeholder: el.getAttribute('placeholder'),
        title: el.getAttribute('title'),
        'aria-label': el.getAttribute('aria-label')
      });
    }
    const origAttrs = originalAttrMap.get(el);
    ['placeholder', 'title', 'aria-label'].forEach(attr => {
      if (!origAttrs[attr]) return;
      const nextAttr = lang === 'vi' ? origAttrs[attr] : translateString(origAttrs[attr], lang);
      if (el.getAttribute(attr) !== nextAttr) {
        el.setAttribute(attr, nextAttr);
      }
    });
  });
}


export function matchesDishSearchQuery(dish, query) {
  const rawQuery = String(query || '').trim();
  if (!rawQuery) return true;

  const normQuery = normalizeSearchText(rawQuery);
  const terms = normQuery.split(/\s+/).filter(Boolean);

  const viName = String(dish?.name || dish?.title || '').trim();
  const viCategory = String(dish?.category || dish?.mealType || '').trim();

  const ingredients = Array.isArray(dish?.ingredients)
    ? dish.ingredients
    : Array.isArray(dish?.requiredIngredients)
      ? dish.requiredIngredients
      : [];

  const ingredientCandidates = ingredients.flatMap(ing => {
    const raw = typeof ing === 'string' ? ing : (ing?.name || ing?.ingredientName || '');
    const clean = String(raw).split('(')[0].trim();
    if (!clean) return [];
    return [raw, clean, trName(clean, 'vi'), trName(clean, 'en'), trName(clean, 'ja')];
  });

  const tags = Array.isArray(dish?.tags)
    ? dish.tags.flatMap(tag => {
        const t = String(tag || '').trim();
        return t ? [t, trName(t, 'vi'), trName(t, 'en'), trName(t, 'ja')] : [];
      })
    : [];

  const candidates = [
    viName,
    dish?.nameEn,
    dish?.nameJa,
    trName(viName, 'vi'),
    trName(viName, 'en'),
    trName(viName, 'ja'),
    viCategory,
    trName(viCategory, 'vi'),
    trName(viCategory, 'en'),
    trName(viCategory, 'ja'),
    ...ingredientCandidates,
    ...tags
  ].filter(Boolean);

  return candidates.some(cand => {
    const normCand = normalizeSearchText(cand);
    if (!normCand) return false;
    return (
      normCand.includes(normQuery) ||
      (terms.length > 1 && terms.every(term => normCand.includes(term)))
    );
  });
}

export function applyLanguageToDOM(lang = getLanguage()) {
  if (typeof document === 'undefined') return;
  const safe = SUPPORTED_LANGUAGES.includes(lang) ? lang : 'vi';
  document.documentElement.lang = safe;

  isApplyingI18n = true;
  try {
    translateElementSubtree(document.body, safe);
  } finally {
    isApplyingI18n = false;
  }
}

export function startI18nObserver() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  if (i18nObserver) return;
  const root = document.querySelector('.mobile-container') || document.body;
  if (!root) return;

  i18nObserver = new MutationObserver(() => {
    if (isApplyingI18n) return;
    const lang = getLanguage();
    if (lang === 'vi') return;
    applyLanguageToDOM(lang);
  });

  i18nObserver.observe(root, {
    childList: true,
    subtree: true
  });
}