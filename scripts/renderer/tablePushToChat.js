// tablePushToChat.js
import { BASE, DERIVED, EDITOR, SYSTEM, USER } from '../../core/manager.js';
import { parseSheetRender, loadValueSheetBySheetHashSheet } from "./sheetCustomRenderer.js";
import { replaceUserTag } from "../../utils/stringUtil.js";


/**
 * 將自定義樣式替換為符合HTML格式的樣式
 * @param {string} replace -自定義樣式字符串
 * @param {string} _viewSheetsContainer -DOM元素，作為工作表的容器
 * @returns {string} -替換後的樣式字符串
 */
function divideCumstomReplace(replace, _viewSheetsContainer) {
    let viewSheetsContainer = '';
    const replaceContent = replace;

    // 1. 提取完整的<style>和<script>標籤
    const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    const scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;

    viewSheetsContainer += (replaceContent.match(styleRegex) || []).join('');
    viewSheetsContainer += (replaceContent.match(scriptRegex) || []).join('');

    // 2. 清除標籤（包括<style>和<script>）
    let dividedContent = replaceContent
        .replace(/<!DOCTYPE html[^>]*>/gi, '')
        .replace(/<html[^>]*>/gi, '')
        .replace(/<\/html>/gi, '')
        .replace(/<head[^>]*>/gi, '')
        .replace(/<\/head>/gi, '')
        .replace(styleRegex, '')  // 新增：移除<style>標籤
        .replace(scriptRegex, ''); // 新增：移除<script>標籤

    // 3. 將樣式和腳本追加到容器
    $(_viewSheetsContainer).append(viewSheetsContainer);
    // console.log('分離後的函數內的樣式數據:', dividedContent);
    return dividedContent;
}

/**
 *  穿插及嵌入渲染
 * @param {@table} tableRole -按同名行提取後的嵌套數組
 * @param {Array} insertMark -是否嵌入的標記
 * @param {Array} indexForTableRole -嵌套數組元素對應的索引
 * @param {Array} _sheets -表格
 * @param {HTMLElement} _viewSheetsContainer -DOM元素，作為工作表的容器
 */
function insertCustomRender(tableRole, insertMark, cycleMark, indexForTableRole, _sheets, _viewSheetsContainer) {
    let customStyle = '';
    let index = 0;
    for (let i = 0; i < tableRole.length; i++) {
        index = indexForTableRole[i]
        // console.log("穿插及嵌入渲染表格角色索引：" + index);
        // console.log(_sheets[index].name, "穿插及嵌入渲染表格角色：" + tableRole[i]);
        _sheets[index].tableSheet = tableRole[i];
        // console.log("穿插及嵌入渲染表格角色賦值給sheet：", _sheets[index].name, _sheets[index].tableSheet);
        const customContent = parseSheetRender(_sheets[index]);
        // console.log("穿插及嵌入渲染表格返回文本customContentt：" + customContent);
        const placeholderPattern = `<replaceHolder${index}([^>]*)><\\/replaceHolder${index}>`;
        const placeholderRegex = new RegExp(placeholderPattern, 'g');

        if (insertMark[i] && customStyle.match(placeholderRegex)) {
            customStyle = customStyle.replace(placeholderRegex, customContent);
        } else {
            customStyle += customContent;
        }
    }
    // console.log("穿插及嵌入最終返回文本customStyle：" + customStyle);
    const sheetContainer = document.createElement('div')    //DOM元素，作為工作表的容器
    sheetContainer.innerHTML = replaceUserTag(customStyle) //替換掉自定義樣式中的<user>標籤
    $(_viewSheetsContainer).append(sheetContainer)
}


/**
 * 使用自定義樣式渲染工作表
 * @param {@table} sheet -工作表數據
 * @param {HTMLElement} _viewSheetsContainer -DOM元素，作為工作表的容器
 */
function ordinarycustomStyleRender(sheet, _viewSheetsContainer) {
    // console.log('普通表格數據:', sheet.tableSheet);
    const customStyle = parseSheetRender(sheet)             //使用 parseSheetRender 解析工作表
    const sheetContainer = document.createElement('div')    //DOM元素，作為工作表的容器
    sheetContainer.innerHTML = replaceUserTag(customStyle) //替換掉自定義樣式中的<user>標籤
    $(_viewSheetsContainer).append(sheetContainer)
}

/**
 * 使用默認樣式渲染工作表
 * @param {*} index -工作表索引
 * @param {*} sheet -工作表數據
 * @param {*} _viewSheetsContainer -DOM元素，作為工作表的容器
 */
function defaultStyleRender(index, sheet, _viewSheetsContainer) {
    const instance = sheet
    const sheetContainer = document.createElement('div')
    const sheetTitleText = document.createElement('h3')
    sheetContainer.style.overflowX = 'none'
    sheetContainer.style.overflowY = 'auto'
    sheetTitleText.innerText = `#${index} ${sheet.name}`

    let sheetElement = null
    sheetElement = instance.renderSheet(cell => cell.element.style.cursor = 'default')
    $(sheetContainer).append(sheetElement)

    $(_viewSheetsContainer).append(sheetTitleText)
    $(_viewSheetsContainer).append(sheetContainer)
    $(_viewSheetsContainer).append(`<hr>`)
}
/** 輔助函數，判定排序後的數組的當前第i行與第i+1行是否為同一表格的循環行，如果是，則返回true，否則返回false。
 * @param {*} cycleDivideMark  -循環標記
 * @param {*} indexForRowAlternate -對應原表格的索引
 * @param {*} i - 行號
 * @returns - 真假值
 */
function cycleJudge(cycleDivideMark, indexForRowAlternate, i) {
    if (i < 0) return false;
    return cycleDivideMark[indexForRowAlternate[i]] === true && cycleDivideMark[indexForRowAlternate[i + 1]] === true && indexForRowAlternate[i] === indexForRowAlternate[i + 1];
}
/**根據工作表的配置(是否使用自定義樣式)，將多個工作表渲染到指定的DOM容器中，支持兩種渲染方式：自定義樣式渲染和默認樣式渲染,自定義樣式又分為普通渲染和穿插渲染
 *
 * @param {*table} _sheets -工作表數組，包含多個工作表數據
 * @param {*} _viewSheetsContainer -DOM元素，作為工作表的容器
 */
async function renderEditableSheetsDOM(_sheets, _viewSheetsContainer) {
    let sumAlternateLevel = 0;          // 計數器，統計需要穿插的表格數量
    let levelIndexAlternate = [];       // 統計需要穿插的層級索引
    let indexOriginary = [];      // 記錄使用普通自定義定樣式的表格索引
    let cycleDivideMark = [];       // 是否具有表格內循環輸出的標記
    console.log("穿插模式是否開啟：" + USER.tableBaseSetting.alternate_switch)
    if (USER.tableBaseSetting.alternate_switch) {    //首先判斷是否開啟了穿插模式，再看是否有必要進入穿插模型
        for (let [index, sheet] of _sheets.entries()) {
            if (sheet.config.useCustomStyle === true) {
                _sheets[index].config.customStyles[sheet.config.selectedCustomStyleKey].replaceDivide = divideCumstomReplace(sheet.config.customStyles[sheet.config.selectedCustomStyleKey].replace, _viewSheetsContainer); //對CSS代碼進行整理使得最後的文本更符合html格式
            }
            if (sheet.config.toChat === true && sheet.config.useCustomStyle === true && sheet.config.alternateTable === true && sheet.config.alternateLevel > 0) {
                sumAlternateLevel++;        // 符合條件的計數器增加
                levelIndexAlternate.push([Number(sheet.config.alternateLevel), index]); // 加入層級和索引對應數組，強制轉換成數字類型，提高健壯性
                sheet.config.skipTop = false;  //穿擦模式只對表格內容進行渲染，且不需要跳過header行
                cycleDivideMark[index] = sheet.config.customStyles[sheet.config.selectedCustomStyleKey].replace.includes('<cycleDivide>');
            }
            else if (sheet.config.toChat === true) {
                indexOriginary.push(index); // 加入普通自定義樣式表格索引
            }
        }
    }
    if (sumAlternateLevel > 0) {
        // console.log('穿插模式');
        let tableAlternate = [];  // 用於存儲需要穿插的表格
        let indexForRowAlternate = [];  // 用於記錄排序後表格的行對應的原表格索引
        // console.log('初始的層級索引對應：', levelIndexAlternate);
        levelIndexAlternate.sort((a, b) => {  // 保證穩定排序
            if (a[0] !== b[0]) {
                return a[0] - b[0]; // 層級不同，按層級排序
            } else {
                return a[1] - b[1]; // 層級相同，按原索引排序（確保穩定）
            }
        });
        // 獲得待排序的表格並記錄原索引
        for (const [level, index] of levelIndexAlternate) {
            const sheetData = loadValueSheetBySheetHashSheet(_sheets[index]).slice(1);
            // 將每張表的所有行平鋪到tableAlternate中
            sheetData.forEach(row => {
                tableAlternate.push(row);
                indexForRowAlternate.push(index); // 記錄原表格索引
            });
        }


        // 創建包含行數據、原表格索引和當前索引的對象數組
        const indexedTable = tableAlternate.map((row, currentIndex) => ({
            row,
            originalIndex: indexForRowAlternate[currentIndex],
            currentIndex
        }));

        // 排序（按第2列角色名）
        indexedTable.sort((a, b) => {
            const clean = (str) => String(str).trim().replace(/[\u200B-\u200D\uFEFF]/g, '').toLowerCase();
            const roleA = clean(a.row[1]) || "";
            const roleB = clean(b.row[1]) || "";

            // 創建角色首次出現的索引映射
            const firstAppearance = new Map();
            indexedTable.forEach((item, idx) => {
                const role = clean(item.row[1]);
                if (!firstAppearance.has(role)) {
                    firstAppearance.set(role, idx);
                }
            });

            // 角色分組排序
            if (roleA !== roleB) {
                return firstAppearance.get(roleA) - firstAppearance.get(roleB);
            }
        });

        // 提取排序後的行和對應的原表格索引
        tableAlternate = indexedTable.map(item => item.row);
        indexForRowAlternate = indexedTable.map(item => item.originalIndex);
        let tableRole = [];     //按同名行分組薰染的臨時輔助數組
        let insertMark = [];    //標記是否要嵌入渲染
        let cycleMark = [];     //臨時輔助數組臨時標記
        let indexForTableRole = [];
        let j = 0;              //標記用變量
        // console.log("排序後的表格：", tableAlternate);
        // 穿插+合併表格的渲染
        for (let i = 0; i < tableAlternate.length; i++) {
            // console.log('當前行：', i, tableAlternate[i][1])
            if (i === tableAlternate.length - 1) {
                if (cycleJudge(cycleDivideMark, indexForRowAlternate, i - 1) || cycleJudge(cycleDivideMark, indexForRowAlternate, i)) {
                    tableRole[j].push(tableAlternate[i]);
                } else {
                    tableRole.push([tableAlternate[i]]);
                    indexForTableRole[j] = indexForRowAlternate[i];
                    insertMark[j] = _sheets[indexForRowAlternate[i]].config.insertTable;
                    cycleMark[j] = false;
                }
                // console.log('最後一行提取結束：', j, tableAlternate[i][1])
                // console.log('最後一行提取結束tableRole', tableRole);
                insertCustomRender(tableRole, insertMark, cycleMark, indexForTableRole, _sheets, _viewSheetsContainer)
            } else if (tableAlternate[i][1] === tableAlternate[i + 1][1]) {
                if (cycleJudge(cycleDivideMark, indexForRowAlternate, i - 1) || cycleJudge(cycleDivideMark, indexForRowAlternate, i)) {  //標記循環的行輸入同一個嵌套數組
                    if (!tableRole[j]) {   //判定是否標記循環開始
                        tableRole[j] = [];
                        indexForTableRole[j] = indexForRowAlternate[i];
                        insertMark[j] = _sheets[indexForRowAlternate[i]].config.insertTable;
                        cycleMark[j] = true;
                        // console.log('循環標記開始', j, i);
                        // console.log('循環標記開始的tableRole：', tableRole);
                    }
                    tableRole[j].push(tableAlternate[i]);
                    if (!cycleJudge(cycleDivideMark, indexForRowAlternate, i)) {  //判定標記循環結束
                        j++;
                        // console.log('循環標記結束', j, i);
                    }
                } else {                                                        //非循環標記的行輸入單獨的嵌套數組
                    tableRole.push([tableAlternate[i]]);
                    indexForTableRole[j] = indexForRowAlternate[i];
                    insertMark[j] = _sheets[indexForRowAlternate[i]].config.insertTable;
                    cycleMark[j] = false;
                    // console.log('非循環輸入提取：', _sheets[indexForRowAlternate[i]].name, j, i);
                    j++;
                }

            } else {
                if (cycleJudge(cycleDivideMark, indexForRowAlternate, i - 1) || cycleJudge(cycleDivideMark, indexForRowAlternate, i)) {
                    tableRole[j].push(tableAlternate[i]);
                    if (!cycleJudge(cycleDivideMark, indexForRowAlternate, i)) {  //判定標記循環結束
                        j++;
                        // console.log('循環標記結束', j, i);
                    }
                } else {
                    tableRole.push([tableAlternate[i]]);
                    indexForTableRole[j] = indexForRowAlternate[i];
                    insertMark[j] = _sheets[indexForRowAlternate[i]].config.insertTable;
                }
                // console.log('同名行提取結束：', j, tableAlternate[i][1])
                // console.log('同名行提取結束tableRole', tableRole);
                insertCustomRender(tableRole, insertMark, cycleMark, indexForTableRole, _sheets, _viewSheetsContainer)
                tableRole = [];
                j = 0;
            }
        }

        // 對普通表格進行渲染
        // console.log('普通表格的索引:', indexOriginary, '普通表格的長度', indexOriginary.length);
        for (let i = 0; i < indexOriginary.length; i++) {
            let sheet = _sheets[indexOriginary[i]];
            sheet.tableSheet = loadValueSheetBySheetHashSheet(sheet);
            // console.log('進行普通渲染當前普通表格內容：',sheet.tableSheet);
            if (sheet.config.toChat === false) continue; // 如果不需要推送到聊天，則跳過
            if (sheet.config.useCustomStyle === true) {
                // 確保 customStyles 存在且選中的樣式有 replace 屬性
                if (sheet.config.customStyles &&
                    sheet.config.selectedCustomStyleKey &&
                    sheet.config.customStyles[sheet.config.selectedCustomStyleKey]?.replace) {
                    sheet.tableSheet = loadValueSheetBySheetHashSheet(sheet);
                    ordinarycustomStyleRender(sheet, _viewSheetsContainer);
                    continue; // 處理完成後跳過默認渲染
                }
            }
            defaultStyleRender(indexOriginary[i], sheet, _viewSheetsContainer);

        }
    }
    else {
        // console.log('進入普通渲染模式');
        for (let [index, sheet] of _sheets.entries()) {
            // 如果不需要推送到聊天，則跳過
            if (sheet.config.toChat === false) continue;

            // 檢查是否使用自定義樣式且滿足條件
            if (sheet.config.useCustomStyle === true) {
                // 確保 customStyles 存在且選中的樣式有 replace 屬性
                if (sheet.config.customStyles &&
                    sheet.config.selectedCustomStyleKey &&
                    sheet.config.customStyles[sheet.config.selectedCustomStyleKey]?.replace) {

                    sheet.tableSheet = loadValueSheetBySheetHashSheet(sheet);
                    ordinarycustomStyleRender(sheet, _viewSheetsContainer);
                    continue; // 處理完成後跳過默認渲染
                }
            }

            // 默認樣式渲染（包括 useCustomStyle=false 或 customStyles 不滿足條件的情況）
            defaultStyleRender(index, sheet, _viewSheetsContainer);
        }
    }
}

/**
 * 將table數據推送至聊天內容中顯示
 * @param sheets
 */
function replaceTableToStatusTag(sheets) {
    let chatContainer
    if (USER.tableBaseSetting.table_to_chat_mode === 'context_bottom') {
        chatContainer = window.document.querySelector('#chat');
    } else if (USER.tableBaseSetting.table_to_chat_mode === 'last_message') {
        chatContainer = window.document.querySelector('.last_mes')?.querySelector('.mes_text'); // 獲取最後一條消息的容器
    } else if (USER.tableBaseSetting.table_to_chat_mode === 'macro') {
        // 在document中查找到{{sheetsView}}的位置

    }

    // 定義具名的事件監聽器函數
    const touchstartHandler = function (event) {
        event.stopPropagation();
    };
    const touchmoveHandler = function (event) {
        event.stopPropagation();
    };
    const touchendHandler = function (event) {
        event.stopPropagation();
    };

    setTimeout(async () => {
        // 此處注意競態條件，可能在setTimeout執行前，上一輪tableStatusContainer還未被添加
        const currentTableStatusContainer = document.querySelector('#tableStatusContainer');
        if (currentTableStatusContainer) {
            // 移除之前的事件監聽器，防止重複添加 (雖然在這個場景下不太可能重複添加)
            currentTableStatusContainer.removeEventListener('touchstart', touchstartHandler);
            currentTableStatusContainer.removeEventListener('touchmove', touchmoveHandler);
            currentTableStatusContainer.removeEventListener('touchend', touchendHandler);
            currentTableStatusContainer?.remove(); // 移除舊的 tableStatusContainer
        }

        // 在這裡添加新的 tableStatusContainer
        const r = USER.tableBaseSetting.to_chat_container.replace(/\$0/g, `<tableStatus id="table_push_to_chat_sheets"></tableStatus>`);
        $(chatContainer).append(`<div class="wide100p" id="tableStatusContainer">${r}</div>`); // 添加新的 tableStatusContainer
        const tableStatusContainer = chatContainer?.querySelector('#table_push_to_chat_sheets');
        renderEditableSheetsDOM(sheets, tableStatusContainer);

        // 獲取新創建的 tableStatusContainer
        const newTableStatusContainer = chatContainer?.querySelector('#tableStatusContainer');
        if (newTableStatusContainer) {
            // 添加事件監聽器，使用具名函數
            newTableStatusContainer.addEventListener('touchstart', touchstartHandler, { passive: false });
            newTableStatusContainer.addEventListener('touchmove', touchmoveHandler, { passive: false });
            newTableStatusContainer.addEventListener('touchend', touchendHandler, { passive: false });
        }
        // console.log('tableStatusContainer:', newTableStatusContainer);
    }, 0);
}

/**
 * 更新最後一條 System 消息的 <tableStatus> 標籤內容
 */
export function updateSystemMessageTableStatus(force = false) {
    console.log("更新最後一條 System 消息的 <tableStatus> 標籤內容", USER.tableBaseSetting.isTableToChat)
    if (force === false) {
        if (USER.tableBaseSetting.isExtensionAble === false || USER.tableBaseSetting.isTableToChat === false) {
            window.document.querySelector('#tableStatusContainer')?.remove();
            return;
        }
    }
    // console.log("更新最後一條 System ")
    const sheets = BASE.hashSheetsToSheets(BASE.getLastSheetsPiece()?.piece.hash_sheets);

    replaceTableToStatusTag(sheets);
}
/**
 * 觸發穿插模式
 */
export function updateAlternateTable() {

    const sheets = BASE.hashSheetsToSheets(BASE.getLastSheetsPiece()?.piece.hash_sheets);

    replaceTableToStatusTag(sheets);
}

/**
 * 新增代碼，打開自定義表格推送渲染器彈窗
 * @returns {Promise<void>}
 */
export async function openTableRendererPopup() {
    const manager = await SYSTEM.getTemplate('customSheetStyle');
    const tableRendererPopup = new EDITOR.Popup(manager, EDITOR.POPUP_TYPE.TEXT, '', { large: true, wide: true, allowVerticalScrolling: true });
    const sheetsData = BASE.getLastSheetsPiece()?.piece.hash_sheets;
    if (!sheetsData) {
        // console.warn("openTableRendererPopup: 未能獲取到有效的 table 對象。");
        return;
    }
    const sheets = BASE.hashSheetsToSheets(sheetsData)[0];
    let sheetElements = '';
    for (let sheet of sheets) {
        if (!sheet.tochat) continue;
        if (!sheet.data.customStyle || sheet.data.customStyle === '') {
            sheetElements += sheet.renderSheet().outerHTML;
            continue;
        }
        // parseTableRender()
    }

    const $dlg = $(tableRendererPopup.dlg);
    const $htmlEditor = $dlg.find('#htmlEditor');
    const $tableRendererDisplay = $dlg.find('#tableRendererDisplay');

    // 修改中實時渲染
    console.log("openTableRendererPopup-elements.rendererDisplay 是否存在:", !!elements.rendererDisplay);
    console.log("jQuery 對象長度:", elements.rendererDisplay?.length || 0);
    const renderHTML = () => {
        $tableRendererDisplay.html(sheetElements);
    };

    renderHTML();
    $htmlEditor.on('input', renderHTML); // 監聽 input 事件，實時渲染

    await tableRendererPopup.show();
}
