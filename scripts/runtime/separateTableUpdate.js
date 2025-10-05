import {BASE, DERIVED, EDITOR, SYSTEM, USER} from '../../core/manager.js';
import { executeIncrementalUpdateFromSummary } from "./absoluteRefresh.js";
import { newPopupConfirm } from '../../components/popupConfirm.js';
import { reloadCurrentChat } from "/script.js"
import {getTablePrompt,initTableData, undoSheets} from "../../index.js"

let toBeExecuted = [];

/**
 * 初始化兩步總結所需的數據
 * @param chat
 * */
function InitChatForTableTwoStepSummary(chat) {
    // 如果currentPiece.uid未定義，則初始化為隨機字符串
    if (chat.uid === undefined) {
        chat.uid = SYSTEM.generateRandomString(22);
    }
    // 如果currentPiece.uid_that_references_table_step_update未定義，則初始化為{}
    if (chat.two_step_links === undefined) {
        chat.two_step_links = {};
    }
    // 如果currentPiece.uid_that_references_table_step_update未定義，則初始化為{}
    if (chat.two_step_waiting === undefined) {
        chat.two_step_waiting = {};
    }
}

/**
 * 獲取當前滑動對話的唯一標識符
 * @param chat
 * @returns {string}
 */
function getSwipeUid(chat) {
    // 初始化chat
    InitChatForTableTwoStepSummary(chat);
    // 獲取當前swipe的唯一標識符
    const swipeUid = `${chat.uid}_${chat.swipe_id}`;
    // 檢查當前swipe是否已經存在必要的數據結構
    if (!(swipeUid in chat.two_step_links)) chat.two_step_links[swipeUid] = [];
    if (!(swipeUid in chat.two_step_waiting)) chat.two_step_waiting[swipeUid] = true;
    return swipeUid;
}

/**
 * 檢查當前chat是否已經被父級chat執行過
 * @param chat
 * @param targetSwipeUid
 * @returns {*}
 */
function checkIfChatIsExecuted(chat, targetSwipeUid) {
    const chatSwipeUid = getSwipeUid(chat); // 獲取當前chat的唯一標識符
    const chatExecutedSwipes = chat.two_step_links[chatSwipeUid]; // 獲取當前chat已經執行過的父級chat
    return chatExecutedSwipes.includes(targetSwipeUid);   // 檢查當前chat是否已經被目標chat執行過
}

/**
 * 處理對話中的標識符
 * @param string
 * @returns {string}
 */
function handleMessages(string) {
    let r = string.replace(/<(tableEdit|think|thinking)>[\s\S]*?<\/\1>/g, '');

    return r;
}

function MarkChatAsWaiting(chat, swipeUid) {
    console.log(USER.getContext().chat);
    console.log('chat.two_step_links:',chat.two_step_links);
    console.log('chat.two_step_waiting:',chat.two_step_waiting);
    chat.two_step_waiting[swipeUid] = true;
}

/**
 * 執行兩步總結
 * */
export async function TableTwoStepSummary(mode) {
    if (mode!=="manual" && (USER.tableBaseSetting.isExtensionAble === false || USER.tableBaseSetting.step_by_step === false)) return

    // 獲取需要執行的兩步總結
    const {piece: todoPiece} = USER.getChatPiece()

    if (todoPiece === undefined) {
        console.log('未找到待填表的對話片段');
        EDITOR.error('未找到待填表的對話片段，請檢查當前對話是否正確。');
        return;
    }
    let todoChats = todoPiece.mes;

    console.log('待填表的對話片段:', todoChats);

    // 檢查是否開啟執行前確認
    const popupContentHtml = `<p>累計 ${todoChats.length} 長度的文本，是否開始獨立填表？</p>`;
    // 移除了模板選擇相關的HTML和邏輯

    const popupId = 'stepwiseSummaryConfirm';
    const confirmResult = await newPopupConfirm(
        popupContentHtml,
        "取消",
        "執行填表",
        popupId,
        "不再提示", // dontRemindText: Permanently disables the popup
        "一直選是"  // alwaysConfirmText: Confirms for the session
    );

    console.log('newPopupConfirm result for stepwise summary:', confirmResult);

    if (confirmResult === false) {
        console.log('用戶取消執行獨立填表: ', `(${todoChats.length}) `, toBeExecuted);
        MarkChatAsWaiting(currentPiece, swipeUid);
    } else {
        // This block executes if confirmResult is true OR 'dont_remind_active'
        if (confirmResult === 'dont_remind_active') {
            console.log('獨立填表彈窗已被禁止，自動執行。');
            EDITOR.info('已選擇“一直選是”，操作將在後臺自動執行...'); // <--- 增加後臺執行提示
        } else { // confirmResult === true
            console.log('用戶確認執行獨立填表 (或首次選擇了“一直選是”並確認)');
        }
        manualSummaryChat(todoChats, confirmResult);
    }
}

/**
 * 手動總結聊天（立即填表）
 * 重構邏輯：
 * 1. 恢復：首先調用內建的 `undoSheets` 函數，將表格狀態恢復到上一版本。
 * 2. 執行：以恢復後的乾淨狀態為基礎，調用標準增量更新流程，向AI請求新的操作並執行。
 * @param {Array} todoChats - 需要用於填表的聊天記錄。
 * @param {string|boolean} confirmResult - 用戶的確認結果。
 */
export async function manualSummaryChat(todoChats, confirmResult) {
    // 步驟一：檢查是否需要執行“撤銷”操作
    // 首先獲取當前的聊天片段，以判斷表格狀態
    const { piece: initialPiece } = USER.getChatPiece();
    if (!initialPiece) {
        EDITOR.error("無法獲取當前的聊天片段，操作中止。");
        return;
    }

    // 只有當表格中已經有內容時，才執行“撤銷並重做”
    if (initialPiece.hash_sheets && Object.keys(initialPiece.hash_sheets).length > 0) {
        console.log('[Memory Enhancement] 立即填表：檢測到表格中有數據，執行恢復操作...');
        try {
            await undoSheets(0);
            EDITOR.success('表格已恢復到上一版本。');
            console.log('[Memory Enhancement] 表格恢復成功，準備執行填表。');
        } catch (e) {
            EDITOR.error('恢復表格失敗，操作中止。', e.message, e);
            console.error('[Memory Enhancement] 調用 undoSheets 失敗:', e);
            return;
        }
    } else {
        console.log('[Memory Enhancement] 立即填表：檢測到為空表，跳過恢復步驟，直接執行填表。');
    }

    // 步驟二：以當前狀態（可能已恢復）為基礎，繼續執行填表
    // 重新獲取 piece，確保我們使用的是最新狀態（無論是原始狀態還是恢復後的狀態）
    const { piece: referencePiece } = USER.getChatPiece();
    if (!referencePiece) {
        EDITOR.error("無法獲取用於操作的聊天片段，操作中止。");
        return;
    }
    
    // 表格數據
    const originText = getTablePrompt(referencePiece);

    // 表格總體提示詞
    const finalPrompt = initTableData(); // 獲取表格相關提示詞
    
    // 設置
    const useMainApiForStepByStep = USER.tableBaseSetting.step_by_step_use_main_api ?? true;
    const isSilentMode = confirmResult === 'dont_remind_active';

    const r = await executeIncrementalUpdateFromSummary(
        todoChats,
        originText,
        finalPrompt,
        referencePiece, // 直接傳遞原始的 piece 對象引用
        useMainApiForStepByStep, // API choice for step-by-step
        USER.tableBaseSetting.bool_silent_refresh, // isSilentUpdate
        isSilentMode // Pass silent mode flag
    );

    console.log('執行獨立填表（增量更新）結果:', r);
    if (r === 'success') {
        // 由於直接在 referencePiece 引用上操作，修改已自動同步，無需手動回寫 hash_sheets。
        toBeExecuted.forEach(chat => {
            const chatSwipeUid = getSwipeUid(chat);
            chat.two_step_links[chatSwipeUid].push(swipeUid);   // 標記已執行的兩步總結
        });
        toBeExecuted = [];

        // 保存並刷新UI
        await USER.saveChat();
        // 根據用戶要求，使用整頁刷新來確保包括宏在內的所有數據都得到更新。
        reloadCurrentChat();
        return true;
    } else if (r === 'suspended' || r === 'error' || !r) {
        console.log('執行增量獨立填表失敗或取消: ', `(${todoChats.length}) `, toBeExecuted);
        return false;
    }
    
}
