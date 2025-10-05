import { BASE, DERIVED, EDITOR, SYSTEM, USER } from '../../core/manager.js';
import { updateSystemMessageTableStatus } from "../renderer/tablePushToChat.js";
import { findNextChatWhitTableData, undoSheets } from "../../index.js";
import { rebuildSheets } from "../runtime/absoluteRefresh.js";
import { openTableHistoryPopup } from "./tableHistory.js";
import { PopupMenu } from "../../components/popupMenu.js";
import { openTableStatisticsPopup } from "./tableStatistics.js";
import { openCellHistoryPopup } from "./cellHistory.js";
import { openSheetStyleRendererPopup } from "./sheetStyleEditor.js";
import { Cell } from "../../core/table/cell.js";

let tablePopup = null
let copyTableData = null
let selectedCell = null
let editModeSelectedRows = []
let viewSheetsContainer = null
const userTableEditInfo = {
    chatIndex: null,
    editAble: false,
    tables: null,
    tableIndex: null,
    rowIndex: null,
    colIndex: null,
}

/**
 * 複製表格
 * @param {*} tables 所有表格數據
 */
export async function copyTable() {
    copyTableData = JSON.stringify(getTableJson({ type: 'chatSheets', version: 1 }))
    if (!copyTableData) return
    $('#table_drawer_icon').click()

    EDITOR.confirm(`正在複製表格數據 (#${SYSTEM.generateRandomString(4)})`, '取消', '粘貼到當前對話').then(async (r) => {
        if (r) {
            await pasteTable()
        }
        if ($('#table_drawer_icon').hasClass('closedIcon')) {
            $('#table_drawer_icon').click()
        }
    })
}

/**
 * 粘貼表格
 * @param {number} mesId 需要粘貼到的消息id
 * @param {Element} viewSheetsContainer 表格容器DOM
 */
async function pasteTable() {
    if (USER.getContext().chat.length === 0) {
        EDITOR.error("沒有記錄載體，表格是保存在聊天記錄中的，請聊至少一輪後再重試")
        return
    }
    const confirmation = await EDITOR.callGenericPopup('粘貼會清空原有的表格數據，是否繼續？', EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "繼續", cancelButton: "取消" });
    if (confirmation) {
        if (copyTableData) {
            const tables = JSON.parse(copyTableData)
            if (!tables.mate === 'chatSheets') return EDITOR.error("導入失敗：文件格式不正確")
            BASE.applyJsonToChatSheets(tables)
            await renderSheetsDOM()
            EDITOR.success('粘貼成功')
        } else {
            EDITOR.error("粘貼失敗：剪切板沒有表格數據")
        }
    }
}

/**
 * 導入表格
 * @param {number} mesId 需要導入表格的消息id
 */
async function importTable(mesId, viewSheetsContainer) {
    if (mesId === -1) {
        EDITOR.error("沒有記錄載體，表格是保存在聊天記錄中的，請聊至少一輪後再重試")
        return
    }

    // 1. 創建一個 input 元素，類型設置為 'file'，用於文件選擇
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    // 設置 accept 屬性，限制只能選擇 JSON 文件，提高用戶體驗
    fileInput.accept = '.json';

    // 2. 添加事件監聽器，監聽文件選擇的變化 (change 事件)
    fileInput.addEventListener('change', function (event) {
        // 獲取用戶選擇的文件列表 (FileList 對象)
        const files = event.target.files;

        // 檢查是否選擇了文件
        if (files && files.length > 0) {
            // 獲取用戶選擇的第一個文件 (這裡假設只選擇一個 JSON 文件)
            const file = files[0];

            // 3. 創建 FileReader 對象，用於讀取文件內容
            const reader = new FileReader();

            // 4. 定義 FileReader 的 onload 事件處理函數
            // 當文件讀取成功後，會觸發 onload 事件
            reader.onload = async function (loadEvent) {
                const button = { text: '導入模板及數據', result: 3 }
                const popup = new EDITOR.Popup("請選擇導入的部分", EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "導入模板及數據", cancelButton: "取消" });
                const result = await popup.show()
                if (result) {
                    const tables = JSON.parse(loadEvent.target.result)
                    console.log("導入內容", tables, tables.mate, !(tables.mate === 'chatSheets'))
                    if (!(tables.mate?.type === 'chatSheets')) return EDITOR.error("導入失敗：文件格式不正確", "請檢查你導入的是否是表格數據")
                    if (result === 3)
                        BASE.applyJsonToChatSheets(tables, "data")
                    else
                        BASE.applyJsonToChatSheets(tables)
                    await renderSheetsDOM()
                    EDITOR.success('導入成功')
                }
            };
            reader.readAsText(file, 'UTF-8'); // 建議指定 UTF-8 編碼，確保中文等字符正常讀取
        }
    });
    fileInput.click();
}

/**
 * 導出表格
 * @param {Array} tables 所有表格數據
 */
async function exportTable() {
    const jsonTables = getTableJson({ type: 'chatSheets', version: 1 })
    if (!jsonTables) return
    const bom = '\uFEFF';
    const blob = new Blob([bom + JSON.stringify(jsonTables)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement('a');
    downloadLink.href = url;
    downloadLink.download = 'table_data.json'; // 默認文件名
    document.body.appendChild(downloadLink); // 必須添加到 DOM 才能觸發下載
    downloadLink.click();
    document.body.removeChild(downloadLink); // 下載完成後移除

    URL.revokeObjectURL(url); // 釋放 URL 對象

    EDITOR.success('已導出');
}

/**
 * 獲取表格Json數據
 */
function getTableJson(mate) {
    if (!DERIVED.any.renderingSheets || DERIVED.any.renderingSheets.length === 0) {
        EDITOR.warning('當前表格沒有數據，無法導出');
        return;
    }
    const sheets = DERIVED.any.renderingSheets.filter(sheet => sheet.enable)
    // const csvTables = sheets.map(sheet => "SHEET-START" + sheet.uid + "\n" + sheet.getSheetCSV(false) + "SHEET-END").join('\n')
    const jsonTables = {}
    sheets.forEach(sheet => {
        jsonTables[sheet.uid] = sheet.getJson()
    })
    jsonTables.mate = mate
    return jsonTables
}

/**
 * 清空表格
 * @param {number} mesId 需要清空表格的消息id
 * @param {Element} viewSheetsContainer 表格容器DOM
 */
async function clearTable(mesId, viewSheetsContainer) {
    if (mesId === -1) return
    const confirmation = await EDITOR.callGenericPopup('清空當前對話的所有表格數據，並重置歷史記錄，該操作無法回退，是否繼續？', EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "繼續", cancelButton: "取消" });
    if (confirmation) {
        await USER.getContext().chat.forEach((piece => {
            if (piece.hash_sheets) {
                delete piece.hash_sheets
            }
            if (piece.dataTable) delete piece.dataTable
        }))
        setTimeout(() => {
            USER.saveSettings()
            USER.saveChat();
            refreshContextView()
            EDITOR.success("表格數據清除成功")
            console.log("已清除表格數據")
        }, 100)
    }
}

/**
 * 設置表格編輯Tips
 * @param {Element} tableEditTips 表格編輯提示DOM
 */
function setTableEditTips(tableEditTips) {
    /* if (!tableEditTips || tableEditTips.length === 0) {
        console.error('tableEditTips is null or empty jQuery object');
        return;
    }
    const tips = $(tableEditTips); // 確保 tableEditTips 是 jQuery 對象
    tips.empty();
    if (USER.tableBaseSetting.isExtensionAble === false) {
        tips.append('目前插件已關閉，將不會要求AI更新表格。');
        tips.css("color", "rgb(211 39 39)");
    } else if (userTableEditInfo.editAble) {
        tips.append('點擊單元格選擇編輯操作。綠色單元格為本輪插入，藍色單元格為本輪修改。');
        tips.css("color", "lightgreen");
    } else {
        tips.append('此表格為中間表格，為避免混亂，不可被編輯和粘貼。你可以打開最新消息的表格進行編輯');
        tips.css("color", "lightyellow");
    } */
}

async function cellDataEdit(cell) {
    const result = await EDITOR.callGenericPopup("編輯單元格", EDITOR.POPUP_TYPE.INPUT, cell.data.value, { rows: 3 })
    if (result) {
        cell.editCellData({ value: result })
        refreshContextView();
        if (cell.type === Cell.CellType.column_header) BASE.refreshTempView(true)
    }
}


async function columnDataEdit(cell) {
    const columnEditor = `
<div class="column-editor">
    <div class="column-editor-header">
        <h3>編輯列數據</h3>
    </div>
    <div class="column-editor-body">
        <div class="column-editor-content">
            <label for="column-editor-input">列數據:</label>
            <textarea id="column-editor-input" rows="5"></textarea>
        </div>
    </div>
</div>
`
    const columnCellDataPopup = new EDITOR.Popup(columnEditor, EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "應用修改", cancelButton: "取消" });
    const historyContainer = $(columnCellDataPopup.dlg)[0];

    await columnCellDataPopup.show();

    if (columnCellDataPopup.result) {
        // cell.editCellData({ value: result })
        refreshContextView();
    }
}

function batchEditMode(cell) {
    DERIVED.any.batchEditMode = true;
    DERIVED.any.batchEditModeSheet = cell.parent;
    EDITOR.confirm(`正在編輯 #${cell.parent.name} 的行`, '取消', '完成').then((r) => {
        DERIVED.any.batchEditMode = false;
        DERIVED.any.batchEditModeSheet = null;
        renderSheetsDOM();
    })
    renderSheetsDOM();
}

// 新的事件處理函數
export function cellClickEditModeEvent(cell) {
    cell.element.style.cursor = 'pointer'
    if (cell.type === Cell.CellType.row_header) {
        cell.element.textContent = ''

        // 在 cell.element 中添加三個 div，一個用於顯示排序，一個用於顯示鎖定按鈕，一個用於顯示刪除按鈕
        const containerDiv = $(`<div class="flex-container" style="display: flex; flex-direction: row; justify-content: space-between; width: 100%;"></div>`)
        const rightDiv = $(`<div class="flex-container" style="margin-right: 3px"></div>`)
        const indexDiv = $(`<span class="menu_button_icon interactable" style="margin: 0; padding: 0 6px; cursor: move; color: var(--SmartThemeBodyColor)">${cell.position[0]}</span>`)
        const lockDiv = $(`<div><i class="menu_button menu_button_icon interactable fa fa-lock" style="margin: 0; border: none; color: var(--SmartThemeEmColor)"></i></div>`)
        const deleteDiv = $(`<div><i class="menu_button menu_button_icon interactable fa fa-xmark redWarningBG" style="margin: 0; border: none; color: var(--SmartThemeEmColor)"></i></div>`)

        $(lockDiv).on('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            if (cell._pre_deletion) return

            cell.parent.hashSheet.forEach(row => {
                if (row[0] === cell.uid) {
                    row.forEach((hash) => {
                        const target = cell.parent.cells.get(hash)
                        target.locked = !target.locked
                        target.element.style.backgroundColor = target.locked ? '#00ff0022' : ''
                    })
                }
            })
        })
        $(deleteDiv).on('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            handleAction(cell, Cell.CellAction.deleteSelfRow)
            //if (cell.locked) return

            /* cell.parent.hashSheet.forEach(row => {
                if (row[0] === cell.uid) {
                    row.forEach((hash) => {
                        const target = cell.parent.cells.get(hash)
                        target._pre_deletion = !target._pre_deletion
                        target.element.style.backgroundColor = target._pre_deletion ? '#ff000044' : ''
                    })
                }
            }) */
        })

        $(rightDiv).append(deleteDiv)
        $(containerDiv).append(indexDiv).append(rightDiv)
        $(cell.element).append(containerDiv)

    } else if (cell.type === Cell.CellType.cell) {
        cell.element.style.cursor = 'text'
        cell.element.contentEditable = true
        cell.element.focus()
        cell.element.addEventListener('blur', (e) => {
            e.stopPropagation();
            e.preventDefault();
            cell.data.value = cell.element.textContent.trim()
        })
    }

    cell.on('click', async (event) => {
        event.stopPropagation();
        event.preventDefault();
    })
}

async function confirmAction(event, text = '是否繼續該操作？') {
    const confirmation = new EDITOR.Popup(text, EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "繼續", cancelButton: "取消" });

    await confirmation.show();
    if (!confirmation.result) return { filterData: null, confirmation: false };
    event()
}

async function cellHistoryView(cell) {
    await openCellHistoryPopup(cell)
}

/**
 * 自定義表格樣式事件
 * @param {*} cell
 */
async function customSheetStyle(cell) {
    await openSheetStyleRendererPopup(cell.parent)
    await refreshContextView();
}

function cellClickEvent(cell) {
    cell.element.style.cursor = 'pointer'

    cell.on('click', async (event) => {
        event.stopPropagation();
        event.preventDefault();

        // 重新獲取hash
        BASE.getLastestSheets()

        if (cell.parent.currentPopupMenu) {
            cell.parent.currentPopupMenu.destroy();
            cell.parent.currentPopupMenu = null;
        }
        cell.parent.currentPopupMenu = new PopupMenu();

        const menu = cell.parent.currentPopupMenu;
        const [rowIndex, colIndex] = cell.position;
        const sheetType = cell.parent.type;

        if (rowIndex === 0 && colIndex === 0) {
            menu.add('<i class="fa-solid fa-bars-staggered"></i> 批量行編輯', () => batchEditMode(cell));
            menu.add('<i class="fa fa-arrow-right"></i> 向右插入列', () => handleAction(cell, Cell.CellAction.insertRightColumn));
            menu.add('<i class="fa fa-arrow-down"></i> 向下插入行', () => handleAction(cell, Cell.CellAction.insertDownRow));
            menu.add('<i class="fa-solid fa-wand-magic-sparkles"></i> 自定義表格樣式', async () => customSheetStyle(cell));
        } else if (colIndex === 0) {
            menu.add('<i class="fa-solid fa-bars-staggered"></i> 批量行編輯', () => batchEditMode(cell));
            menu.add('<i class="fa fa-arrow-up"></i> 向上插入行', () => handleAction(cell, Cell.CellAction.insertUpRow));
            menu.add('<i class="fa fa-arrow-down"></i> 向下插入行', () => handleAction(cell, Cell.CellAction.insertDownRow));
            menu.add('<i class="fa fa-trash-alt"></i> 刪除行', () => handleAction(cell, Cell.CellAction.deleteSelfRow), menu.ItemType.warning)
        } else if (rowIndex === 0) {
            menu.add('<i class="fa fa-i-cursor"></i> 編輯該列', async () => await cellDataEdit(cell));
            menu.add('<i class="fa fa-arrow-left"></i> 向左插入列', () => handleAction(cell, Cell.CellAction.insertLeftColumn));
            menu.add('<i class="fa fa-arrow-right"></i> 向右插入列', () => handleAction(cell, Cell.CellAction.insertRightColumn));
            menu.add('<i class="fa fa-trash-alt"></i> 刪除列', () => confirmAction(() => { handleAction(cell, Cell.CellAction.deleteSelfColumn) }, '確認刪除列？'), menu.ItemType.warning);
        } else {
            menu.add('<i class="fa fa-i-cursor"></i> 編輯該單元格', async () => await cellDataEdit(cell));
            menu.add('<i class="fa-solid fa-clock-rotate-left"></i> 單元格歷史記錄', async () => await cellHistoryView(cell));
        }

        // 設置彈出菜單後的一些非功能性派生操作，這裡必須使用setTimeout，否則會導致菜單無法正常顯示
        setTimeout(() => {

        }, 0)

        const element = event.target

        // 備份當前cell的style，以便在菜單關閉時恢復
        const style = element.style.cssText;

        // 獲取單元格位置
        const rect = element.getBoundingClientRect();
        const tableRect = viewSheetsContainer.getBoundingClientRect();

        // 計算菜單位置（相對於表格容器）
        const menuLeft = rect.left - tableRect.left;
        const menuTop = rect.bottom - tableRect.top;
        const menuElement = menu.renderMenu();
        $(viewSheetsContainer).append(menuElement);

        // 高亮cell
        element.style.backgroundColor = 'var(--SmartThemeUserMesBlurTintColor)';
        element.style.color = 'var(--SmartThemeQuoteColor)';
        element.style.outline = '1px solid var(--SmartThemeQuoteColor)';
        element.style.zIndex = '999';

        menu.show(menuLeft, menuTop).then(() => {
            element.style.cssText = style;
        })
        menu.frameUpdate((menu) => {
            // 重新定位菜單
            const rect = element.getBoundingClientRect();
            const tableRect = viewSheetsContainer.getBoundingClientRect();

            // 計算菜單位置（相對於表格容器）
            const menuLeft = rect.left - tableRect.left;
            const menuTop = rect.bottom - tableRect.top;
            menu.popupContainer.style.left = `${menuLeft}px`;
            menu.popupContainer.style.top = `${menuTop + 3}px`;
        })
    })
    cell.on('', () => {
        console.log('cell發生了改變:', cell)
    })
}

function handleAction(cell, action) {
    cell.newAction(action)
    refreshContextView();
    if (cell.type === Cell.CellType.column_header) BASE.refreshTempView(true)
}

export async function renderEditableSheetsDOM(_sheets, _viewSheetsContainer, _cellClickEvent = cellClickEvent) {
    for (let [index, sheet] of _sheets.entries()) {
        if (!sheet.enable) continue
        const instance = sheet
        console.log("渲染：", instance)
        const sheetContainer = document.createElement('div')
        const sheetTitleText = document.createElement('h3')
        sheetContainer.style.overflowX = 'none'
        sheetContainer.style.overflowY = 'auto'
        sheetTitleText.innerText = `#${index} ${sheet.name}`

        let sheetElement = null

        if (DERIVED.any.batchEditMode === true) {
            if (DERIVED.any.batchEditModeSheet?.name === instance.name) {
                sheetElement = await instance.renderSheet(cellClickEditModeEvent)
            } else {
                sheetElement = await instance.renderSheet((cell) => {
                    cell.element.style.cursor = 'default'
                })
                sheetElement.style.cursor = 'default'
                sheetElement.style.opacity = '0.5'
                sheetTitleText.style.opacity = '0.5'
            }
        } else {
            sheetElement = await instance.renderSheet(_cellClickEvent)
        }
        // 已集成到 Sheet.renderSheet 內部，這裡無需再次調用
        console.log("渲染表格：", sheetElement)
        $(sheetContainer).append(sheetElement)

        $(_viewSheetsContainer).append(sheetTitleText)
        $(_viewSheetsContainer).append(sheetContainer)
        $(_viewSheetsContainer).append(`<hr>`)
    }
}

/**
 * 恢復表格
 * @param {number} mesId 需要清空表格的消息id
 * @param {Element} tableContainer 表格容器DOM
 */
async function undoTable(mesId, tableContainer) {
    if (mesId === -1) return
    //const button = { text: '撤銷10輪', result: 3 }
    const popup = new EDITOR.Popup("撤銷指定輪次內的所有手動修改及重整理數據，恢復表格", EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "撤銷本輪", cancelButton: "取消" });
    const result = await popup.show()
    if (result) {
        await undoSheets(0)
        EDITOR.success('恢復成功')
    }
}


async function renderSheetsDOM(mesId = -1) {
    const task = new SYSTEM.taskTiming('renderSheetsDOM_task')
    DERIVED.any.renderingMesId = mesId
    updateSystemMessageTableStatus();
    task.log()
    const { deep: lastestDeep, piece: lastestPiece } = BASE.getLastSheetsPiece()
    const { piece, deep } = mesId === -1 ? { piece: lastestPiece, deep: lastestDeep } : { piece: USER.getContext().chat[mesId], deep: mesId }
    if (!piece || !piece.hash_sheets) return;

    if (deep === lastestDeep) DERIVED.any.isRenderLastest = true;
    else DERIVED.any.isRenderLastest = false;
    DERIVED.any.renderDeep = deep;

    const sheets = BASE.hashSheetsToSheets(piece.hash_sheets);
    sheets.forEach((sheet) => {
        sheet.hashSheet = sheet.hashSheet.filter((row) => {
            return (sheet.cells.get(row[0]).isDeleted !== true);
        })
        sheet.cells.forEach((cell) => {
            cell.isDeleted = false;
        })
    })
    console.log('renderSheetsDOM:', piece, sheets)
    DERIVED.any.renderingSheets = sheets

    task.log()
    $(viewSheetsContainer).empty()
    viewSheetsContainer.style.paddingBottom = '150px'
    renderEditableSheetsDOM(sheets, viewSheetsContainer, DERIVED.any.isRenderLastest ? undefined : () => { })
    $("#table_indicator").text(DERIVED.any.isRenderLastest ? "現在是可修改的活動表格" : `現在是第${deep}輪對話中的舊錶格，不可被更改`)
    task.log()
}

let initializedTableView = null
async function initTableView(mesId) {
    initializedTableView = $(await SYSTEM.getTemplate('manager')).get(0);
    viewSheetsContainer = initializedTableView.querySelector('#tableContainer');
    // setTableEditTips($(initializedTableView).find('#tableEditTips'));    // 確保在 table_manager_container 存在的情況下查找 tableEditTips

    // 設置編輯提示
    // 點擊打開查看錶格數據統計
    $(document).on('click', '#table_data_statistics_button', function () {
        EDITOR.tryBlock(openTableStatisticsPopup, "打開表格統計失敗")
    })
    // 點擊打開查看錶格歷史按鈕
    $(document).on('click', '#dataTable_history_button', function () {
        EDITOR.tryBlock(openTableHistoryPopup, "打開表格歷史失敗")
    })
    // 點擊清空表格按鈕
    $(document).on('click', '#clear_table_button', function () {
        EDITOR.tryBlock(clearTable, "清空表格失敗", userTableEditInfo.chatIndex, viewSheetsContainer);
    })
    $(document).on('click', '#table_rebuild_button', function () {
        EDITOR.tryBlock(rebuildSheets, "重建表格失敗");
    })
    // 點擊編輯表格按鈕
    $(document).on('click', '#table_edit_mode_button', function () {
        // openTableEditorPopup();
    })
    // 點擊恢復表格按鈕
    $(document).on('click', '#table_undo', function () {
        EDITOR.tryBlock(undoTable, "恢復表格失敗");
    })
    // 點擊複製表格按鈕
    $(document).on('click', '#copy_table_button', function () {
        EDITOR.tryBlock(copyTable, "複製表格失敗");
    })
    // 點擊導入表格按鈕
    $(document).on('click', '#import_table_button', function () {
        EDITOR.tryBlock(importTable, "導入表格失敗", userTableEditInfo.chatIndex, viewSheetsContainer);
    })
    // 點擊導出表格按鈕
    $(document).on('click', '#export_table_button', function () {
        EDITOR.tryBlock(exportTable, "導出表格失敗");
    })
    // 點擊前表按鈕
    $(document).on('click', '#table_prev_button', function () {
        const deep = DERIVED.any.renderDeep;
        const { deep: prevDeep } = BASE.getLastSheetsPiece(deep - 1, 20, false);
        if (prevDeep === -1) {
            EDITOR.error("沒有更多的表格數據了")
            return
        }
        renderSheetsDOM(prevDeep);
    })

    // 點擊後表按鈕
    $(document).on('click', '#table_next_button', function () {
        const deep = DERIVED.any.renderDeep;
        console.log("當前深度：", deep)
        const { deep: nextDeep } = BASE.getLastSheetsPiece(deep + 1, 20, false, "down");
        if (nextDeep === -1) {
            EDITOR.error("沒有更多的表格數據了")
            return
        }
        renderSheetsDOM(nextDeep);
    })

    return initializedTableView;
}

export async function refreshContextView(mesId = -1) {
    if (BASE.contextViewRefreshing) return
    BASE.contextViewRefreshing = true
    await renderSheetsDOM(mesId);
    console.log("刷新表格視圖")
    BASE.contextViewRefreshing = false
}

export async function getChatSheetsView(mesId = -1) {
    // 如果已經初始化過，直接返回緩存的容器，避免重複創建
    if (initializedTableView) {
        // 更新表格內容，但不重新創建整個容器
        await renderSheetsDOM();
        return initializedTableView;
    }
    return await initTableView(mesId);
}
