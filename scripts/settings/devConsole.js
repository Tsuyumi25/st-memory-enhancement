import {EDITOR, SYSTEM, USER, BASE} from '../../core/manager.js';
import JSON5 from '../../utils/json5.min.mjs'

let isPopupOpening = false; // 防止在彈窗打開時推送日誌導致循環
let debugEventHistory = [];

function updateTableDebugLog(type, message, detail = "", timeout, stack) {
    const newLog = {
        time: new Date().toLocaleTimeString(),
        type: type,
        message: message || '',
        stack,
    };
    switch (type) {
        case 'info':
            toastr.info(message, detail, { timeOut: timeout });
            break;
        case 'success':
            toastr.success(message, detail, { timeOut: timeout });
            break;
        case 'warning':
            console.warn(message, detail);
            toastr.warning(message, detail, { timeOut: timeout });
            break;
        case 'error':
            console.error(message, detail);
            // Assuming 'detail' is intended as the title for toastr.
            // If detail is an empty string, toastr might not show a title, which is fine.
            toastr.error(message, detail, { timeOut: timeout });
            if (isPopupOpening) break;
            if (USER.tableBaseSetting.tableDebugModeAble) {
                setTimeout(() => {
                    openTableDebugLogPopup().then(r => {});
                }, 0);
            }
            break;
        case 'clear':
            toastr.clear();
            break;
        default:
            break;
    }

    if (isPopupOpening) return;
    debugEventHistory = debugEventHistory || [];
    debugEventHistory.unshift(newLog);
}

const copyButtonStyle = `
<div class="menu_button log-copy-button">
    <i class="fa-solid fa-copy"></i>
</div>
`

async function copyPopup(log) {
    const logDetails = `Time: ${log.time}\nType: ${log.type}\nMessage: ${log.message}${log.stack ? `\nStack:\n${log.stack}` : ''}`;
    const textarea = $('<textarea class="log-copy-textarea" style="height: 100%"></textarea>').val(logDetails);
    const manager = await SYSTEM.getTemplate('popup');
    const copyPopupInstance = new EDITOR.Popup(manager, EDITOR.POPUP_TYPE.TEXT, '', { large: true, wide: true, allowVerticalScrolling: true });
    const container = copyPopupInstance.dlg.querySelector('#popup_content');
    container.append(textarea[0]);

    textarea.focus();
    textarea.select();
    await copyPopupInstance.show();
}

/**
 * 渲染Debug日誌到容器
 * @param $container jQuery對象，日誌容器
 * @param logs 日誌數組
 * @param onlyError 是否僅顯示錯誤日誌
 */
function renderDebugLogs($container, logs, onlyError) {
    $container.empty(); // 清空容器

    if (!logs || logs.length === 0) {
        $container.append('<div class="debug-log-item">No debug log found.</div>');
        return;
    }

    // 用於匹配堆棧信息行，並捕獲函數名、URL和行號列號
    const stackLineRegex = /at\s+([^\s]*?)\s+\((https?:\/\/[^\s:]+(?::\d+)?(?:[^\s:]+)*)(?::(\d+):(\d+))?\)/g;
    logs.forEach(log => {
        if (onlyError && log.type !== 'error') {
            return; // 如果只顯示錯誤日誌且當前日誌不是 error 類型，則跳過
        }

        const logElement = $('<div class="debug-log-item"></div>'); // 創建一個 div 元素來顯示每條 log
        const timeSpan = $('<span class="log-time"></span>').text(`[${log.time}]`);
        const typeSpan = $('<span class="log-type"></span>').addClass(`log-type-${log.type}`).text(`[${log.type}]`);
        const messageSpan = $('<span class="log-message"></span>').text(log.message);
        const copyButton = $(`${copyButtonStyle}`);

        logElement.append(timeSpan).append(' ').append(typeSpan).append(': ').append(messageSpan).append(' ').append(copyButton); // 添加複製按鈕

        copyButton.on('click', () => {
            copyPopup(log);
        })

        if (log.stack) {
            // 使用正則表達式替換堆棧信息行，並高亮函數名，URL可點擊
            const formattedStack = log.stack.replace(stackLineRegex, (match, functionName, urlBase, lineNumber, columnNumber) => {
                // functionName 是函數名 (例如 getPromptAndRebuildTable, dispatch)
                // urlBase 是鏈接的基礎部分
                // lineNumber 是行號 (如果存在)
                // columnNumber 是列號 (如果存在)

                let functionNameHtml = '';
                if (functionName) {
                    functionNameHtml = `<span style="color: #bbb">${functionName}</span> `;
                }
                let linkHtml = `<a href="${urlBase}" target="_blank" style="color: rgb(98, 145, 179)">${urlBase}</a>`;
                let locationHtml = '';
                if (lineNumber && columnNumber) {
                    locationHtml = `<span style="color: rgb(98, 145, 179)">:${lineNumber}:${columnNumber}</span>`;
                }
                return `at ${functionNameHtml}(${linkHtml}${locationHtml})`; // 重新構建堆棧信息行
            });
            const stackPre = $('<pre class="log-stack"></pre>').html(formattedStack);
            logElement.append(stackPre);
        }

        $container.append(logElement);
    });
}

export const consoleMessageToEditor = {
    info: (message, detail, timeout) => updateTableDebugLog('info', message, detail, timeout),
    success: (message, detail, timeout) => updateTableDebugLog('success', message, detail, timeout),
    warning: (message, detail, timeout) => updateTableDebugLog('warning', message, detail, timeout),
    // 如果 error 參數是一個真正的 Error 對象，則可以附加 error.message 或 error.name。
    // 但如果調用者只傳遞了字符串，那麼 error 參數會是 undefined。
    // 假設主要的錯誤信息已經在 message 或 detail 中。
    // 如果需要顯示堆棧，則 error 參數應該是 Error 對象。
    error: (message, detail, errorObj, timeout) => {
        let fullMessage = message;
        // 如果 detail 存在，可以考慮如何合併它，或者假設它已包含在 message 中。
        // For now, let's assume 'message' contains the primary string and 'detail' is secondary.
        // The 'errorObj' is specifically for stack trace.
        updateTableDebugLog('error', fullMessage, detail, timeout, errorObj?.stack);
    },
    clear: () => updateTableDebugLog('clear', ''),
}

/**
 * +.新增代碼，打開自定義表格推送渲染器彈窗
 * @returns {Promise<void>}
 */
export async function openTableDebugLogPopup() {
    if (!SYSTEM.lazy('openTableDebugLogPopup')) return;

    isPopupOpening = true;
    const manager = await SYSTEM.getTemplate('debugLog');
    const tableDebugLogPopup = new EDITOR.Popup(manager, EDITOR.POPUP_TYPE.TEXT, '', { large: true, wide: true, allowVerticalScrolling: true });
    const $dlg = $(tableDebugLogPopup.dlg);
    const $debugLogContainer = $dlg.find('#debugLogContainer');
    const $onlyErrorLogCheckbox = $dlg.find('#only_error_log'); // 獲取 checkbox
    const $exportButton = $dlg.find('#table_debug_log_export_button'); // 獲取導出按鈕
    const $exportInfoButton = $dlg.find('#table_debug_info_export_button'); // 獲取導出調試信息按鈕
    const $importInfoButton = $dlg.find('#table_debug_info_import_button'); // 獲取導入調試信息按鈕

    $debugLogContainer.empty(); // 清空容器，避免重複顯示舊日誌
    toastr.clear()

    // 初始化渲染日誌，根據 checkbox 狀態決定是否只顯示 error
    renderDebugLogs($debugLogContainer, debugEventHistory, $onlyErrorLogCheckbox.is(':checked'));

    $onlyErrorLogCheckbox.off('change').on('change', function () { // 移除之前的事件監聽，避免重複綁定
        const onlyError = $(this).is(':checked'); // 獲取 checkbox 的選中狀態
        renderDebugLogs($debugLogContainer, debugEventHistory, onlyError); // 重新渲染日誌
    });
    $exportButton.on('click', () => {
        const logData = debugEventHistory.map(log => {
            return {
                time: log.time,
                type: log.type,
                message: log.message,
                stack: log.stack
            }
        });
        const logDataString = JSON5.stringify(logData, null, 2);
        const blob = new Blob([logDataString], {type: 'application/json'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'table_debug_log.json';
        a.click();
        URL.revokeObjectURL(url);
    })

    $exportInfoButton.on('click', () => {
        const infoData = {
            chatMate: BASE.sheetsData.context,
            lastestSheet: BASE.getLastSheetsPiece(),
            allHash: USER.getContext().chat.map(chat => chat.hash_sheets ?? null),
        };
        const infoDataString = JSON.stringify(infoData, null, 2);
        const blob = new Blob([infoDataString], {type: 'application/json'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'table_debug_info.json';
        a.click();
        URL.revokeObjectURL(url);
    })

    $importInfoButton.on('click', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = async (event) => {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const json = JSON.parse(e.target.result);
                    BASE.sheetsData.context = json.chatMate;
                    const lastestPiece = USER.getChatPiece().piece
                    lastestPiece.hash_sheets = json.lastestSheet.piece.hash_sheets;
                    console.log('導入的調試信息：', json);
                    USER.saveChat()
                } catch (error) {
                    console.error('導入失敗：', error);
                }
            };
            reader.readAsText(file);
        };
        input.click();
    });

    await tableDebugLogPopup.show();
    isPopupOpening = false;
}
