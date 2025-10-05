import { BASE, DERIVED, EDITOR, SYSTEM, USER } from '../manager.js';
import { SheetBase } from "./base.js";
import { cellStyle, filterSavingData } from "./utils.js";
import { Cell } from "./cell.js";
/**
 * 表格類，用於管理表格數據
 * @description 表格類用於管理表格數據，包括表格的名稱、域、類型、單元格數據等
 * @description 表格類還提供了對錶格的操作，包括創建、保存、刪除、渲染等
 */
export class Sheet extends SheetBase {
    constructor(target = null) {
        super(target);

        this.currentPopupMenu = null;           // 用於跟蹤當前彈出的菜單 - 移動到 Sheet (如果需要PopupMenu仍然在Sheet中管理)
        this.element = null;                    // 用於存儲渲染後的 table 元素
        this.lastCellEventHandler = null;       // 保存最後一次使用的 cellEventHandler
        this.template = null;       // 用於存儲模板
        this.#load(target);
    }

    /**
     * 渲染表格
     * @description 接受 cellEventHandler 參數，提供一個 `Cell` 對象作為回調函數參數，用於處理單元格事件
     * @description 可以通過 `cell.parent` 獲取 Sheet 對象，因此不再需要傳遞 Sheet 對象
     * @description 如果不傳遞 cellEventHandler 參數，則使用上一次的 cellEventHandler
     * @param {Function} cellEventHandler
     * @param targetHashSheet
     * */
    renderSheet(cellEventHandler = this.lastCellEventHandler, targetHashSheet = this.hashSheet, lastCellsHashSheet = null) {
        this.lastCellEventHandler = cellEventHandler;

        // 預先計算渲染所需的數據副本，避免修改實際的 this.hashSheet
        const currentHashSheet = Array.isArray(targetHashSheet) ? targetHashSheet : (this.hashSheet || []);
        // 僅對數組做本地淺拷貝；不要調用 BASE.copyHashSheets（它面向 hash_sheets 映射對象，不是二維數組）
        let renderHashSheet = Array.isArray(currentHashSheet)
            ? currentHashSheet.map(r => (Array.isArray(r) ? r.slice() : []))
            : [];

        // 集成單元格高亮邏輯（來源：chatSheetsDataView.cellHighlight）
        // 1) 獲取上一輪的 hash_sheets（優先使用參數；若無參數且存在渲染上下文，則自動計算）
        let prevHashSheetsMap = lastCellsHashSheet;
        if (prevHashSheetsMap === null && typeof DERIVED?.any?.renderDeep === 'number' && DERIVED.any.renderDeep !== 0) {
            try {
                prevHashSheetsMap = BASE.getLastSheetsPiece(DERIVED.any.renderDeep - 1, 3, false)?.piece?.hash_sheets;
                if (prevHashSheetsMap) prevHashSheetsMap = BASE.copyHashSheets(prevHashSheetsMap);
            } catch (_) {
                // 忽略獲取失敗，保持無高亮
            }
        }

        const lastHashSheet = prevHashSheetsMap?.[this.uid] || [];

        // 2) 找出被刪除的行（上一輪存在但本輪不存在的行首），並在渲染副本中插入這些行用於高亮展示（不修改實際數據）
        const deleteRowFirstHashes = [];
        if (prevHashSheetsMap) {
            const currentFlat = currentHashSheet.flat();
            lastHashSheet.forEach((row, index) => {
                if (!currentFlat.includes(row?.[0])) {
                    deleteRowFirstHashes.push(row?.[0]);
                    // 在渲染副本中插入
                    const rowCopy = row ? row.slice() : [];
                    renderHashSheet.splice(index, 0, rowCopy);
                }
            });
        }

        // DOM 構建
        this.element = document.createElement('table');
        this.element.classList.add('sheet-table', 'tableDom');
        this.element.style.position = 'relative';
        this.element.style.display = 'flex';
        this.element.style.flexDirection = 'column';
        this.element.style.flexGrow = '0';
        this.element.style.flexShrink = '1';

        const styleElement = document.createElement('style');
        styleElement.textContent = cellStyle;
        this.element.appendChild(styleElement);

        const tbody = document.createElement('tbody');
        this.element.appendChild(tbody);
        // 清空 tbody 的內容
        tbody.innerHTML = '';

        // 遍歷渲染用的 hashSheet 副本，渲染每一個單元格
        renderHashSheet.forEach((rowUids, rowIndex) => {
            const rowElement = document.createElement('tr');
            rowUids.forEach((cellUid, colIndex) => {
                let cell = this.cells.get(cellUid)
                if (!cell) {
                    console.warn(`Cell not found: ${cellUid}`);
                    cell = new Cell(this); // 如果沒有找到對應的單元格，則創建一個新的 Cell 實例
                    cell.uid = cellUid; // 設置 uid
                    cell.data = { value: '' }; // 初始化數據
                    this.cells.set(cellUid, cell); // 將新創建的單元格添加到 cells 中
                }
                const cellElement = cell.initCellRender(rowIndex, colIndex);
                rowElement.appendChild(cellElement);    // 調用 Cell 的 initCellRender 方法，仍然需要傳遞 rowIndex, colIndex 用於渲染單元格內容
                if (cellEventHandler) {
                    cellEventHandler(cell);
                }
            });
            tbody.appendChild(rowElement); // 將 rowElement 添加到 tbody 中
        });

        // 若無上一輪數據，則不進行高亮，直接返回
        if (!prevHashSheetsMap) return this.element;

        // 噹噹前或上一輪表格都只有表頭（或為空）時，直接返回（不做 keep-all 處理）
        if ((currentHashSheet.length < 2) && (lastHashSheet.length < 2)) {
            renderHashSheet[0].forEach((hash) => {
                const sheetCell = this.cells.get(hash);
                const cellElement = sheetCell?.element;
                cellElement.classList.add('keep-all-item');
            })
            return this.element; // 表格內容為空時不執行後續邏輯，提升健壯性
        }

        const lastHashSheetFlat = lastHashSheet.flat();

        // 3) 為每個單元格打上變化類型標記（基於渲染副本）
        const changeSheet = renderHashSheet.map((row) => {
            const isNewRow = !lastHashSheetFlat.includes(row?.[0]);
            const isDeletedRow = deleteRowFirstHashes.includes(row?.[0]);
            return row.map((hash) => {
                if (isNewRow) return { hash, type: 'newRow' };
                if (isDeletedRow) return { hash, type: 'deletedRow' };
                if (!lastHashSheetFlat.includes(hash)) return { hash, type: 'update' };
                return { hash, type: 'keep' };
            })
        });

        // 4) 根據變化類型為元素添加樣式類
        let isKeepAllSheet = true;
        let isKeepAllCol = Array.from({ length: changeSheet[0].length }, (_, i) => i < 2 ? false : true);
        changeSheet.forEach((row, rowIndex) => {
            if (rowIndex === 0) return;
            let isKeepAllRow = true;
            row.forEach((cell, colIndex) => {
                const sheetCell = this.cells.get(cell.hash);
                const cellElement = sheetCell?.element;
                if (!cellElement) return;

                if (cell.type === 'newRow') {
                    cellElement.classList.add('insert-item');
                    isKeepAllRow = false;
                    isKeepAllCol[colIndex] = false;
                } else if (cell.type === 'update') {
                    cellElement.classList.add('update-item');
                    isKeepAllRow = false;
                    isKeepAllCol[colIndex] = false;
                } else if (cell.type === 'deletedRow') {
                    cellElement.classList.add('delete-item');
                    isKeepAllRow = false;
                } else {
                    cellElement.classList.add('keep-item');
                }
            });
            if (isKeepAllRow) {
                row.forEach((cell) => {
                    const sheetCell = this.cells.get(cell.hash);
                    const cellElement = sheetCell?.element;
                    cellElement.classList.add('keep-all-item');
                })
            } else {
                isKeepAllSheet = false;
            }
        });
        if (isKeepAllSheet) {
            renderHashSheet[0].forEach((hash) => {
                const sheetCell = this.cells.get(hash);
                const cellElement = sheetCell?.element;
                cellElement.classList.add('keep-all-item');
            })
        } else {
            renderHashSheet.forEach((row) => {
                row.filter((_, i) => isKeepAllCol[i]).forEach((hash) => {
                    const sheetCell = this.cells.get(hash);
                    const cellElement = sheetCell?.element;
                    cellElement.classList.add('keep-all-item');
                })
            })
        }

        return this.element;
    }

    /**
     * 保存表格數據
     * @returns {Sheet|boolean}
     */
    save(targetPiece = USER.getChatPiece()?.piece, manualSave = false) {
        const sheetDataToSave = this.filterSavingData()
        sheetDataToSave.template = this.template?.uid;

        let sheets = BASE.sheetsData.context ?? [];
        try {
            if (sheets.some(t => t.uid === sheetDataToSave.uid)) {
                sheets = sheets.map(t => t.uid === sheetDataToSave.uid ? sheetDataToSave : t);
            } else {
                sheets.push(sheetDataToSave);
            }
            BASE.sheetsData.context = sheets;
            if (!targetPiece) {
                console.log("沒用消息能承載hash_sheets數據，不予保存")
                return this
            }
            if (!targetPiece.hash_sheets) targetPiece.hash_sheets = {};
            targetPiece.hash_sheets[this.uid] = this.hashSheet?.map(row => row.map(hash => hash));
            console.log('保存表格數據', targetPiece, this.hashSheet);
            if (!manualSave) USER.saveChat();

            return this;
        } catch (e) {
            EDITOR.error(`保存模板失敗`, e.message, e);
            return false;
        }
    }

    /**
     * 創建新的 Sheet 實例
     * @returns {Sheet} - 返回新的 Sheet 實例
     */
    createNewSheet(column = 2, row = 2, isSave = true) {
        this.init(column, row);     // 初始化基本數據結構
        this.uid = `sheet_${SYSTEM.generateRandomString(8)}`;
        this.name = `新表格_${this.uid.slice(-4)}`;
        if (isSave) this.save();    // 保存新創建的 Sheet
        return this;                // 返回 Sheet 實例自身
    }

    /**
     * 獲取表格內容的提示詞，可以通過指定['title', 'node', 'headers', 'rows', 'editRules']中的部分，只獲取部分內容
     * @returns 表格內容提示詞
     */
    getTableText(index, customParts = ['title', 'node', 'headers', 'rows', 'editRules']) {
        console.log('獲取表格內容提示詞', this)
        if (this.triggerSend && this.triggerSendDeep < 1) return ''; // 如果觸發深度=0，則不發送，可以用作信息一覽表
        const title = `* ${index}:${this.name}\n`;
        const node = this.source.data.note && this.source.data.note !== '' ? '【說明】' + this.source.data.note + '\n' : '';
        const headers = "rowIndex," + this.getCellsByRowIndex(0).slice(1).map((cell, index) => index + ':' + cell.data.value).join(',') + '\n';
        let rows = this.getSheetCSV()
        const editRules = this.#getTableEditRules() + '\n';
        // 新增觸發式表格內容發送，檢索聊天內容的角色名


        if (rows && this.triggerSend) {
            const chats = USER.getContext().chat;
            console.log("進入觸發發送模式,測試獲取chats", chats)
            // 提取所有聊天內容中的 content 值
            const chat_content = getLatestChatHistory(chats, this.triggerSendDeep)
            console.log('獲取聊天內容: ', chat_content)
            console.log("聊天內容類型:", typeof (chat_content))
            const rowsArray = rows.split('\n').filter(line => {
                line = line.trim();
                if (!line) return false;
                const parts = line.split(',');
                const str1 = parts?.[1] ?? ""; // 字符串1對應索引1
                return chat_content.includes(str1);
            });
            rows = rowsArray.join('\n');
        }
        let result = '';
        console.log('測試獲取表格內容提示詞', customParts, result, this);
        if (customParts.includes('title')) {
            result += title;
        }
        if (customParts.includes('node')) {
            result += node;
        }
        if (customParts.includes('headers')) {
            result += '【表格內容】\n' + headers;
        }
        if (customParts.includes('rows')) {
            result += rows;
        }
        if (customParts.includes('editRules')) {
            result += editRules;
        }
        return result;
    }


    /**
     * 獲取表格的content數據（與舊版兼容）
     * @returns {string[][]} - 返回表格的content數據
     */
    getContent(withHead = false) {
        if (!withHead && this.isEmpty()) return [];
        const content = this.hashSheet.map((row) =>
            row.map((cellUid) => {
                const cell = this.cells.get(cellUid);
                if (!cell) return "";
                return cell.data.value;
            })
        );

        // 去掉每一行的第一個元素
        const trimmedContent = content.map(row => row.slice(1));
        if (!withHead) return trimmedContent.slice(1);
        return content;
    }

    getJson() {
        const sheetDataToSave = this.filterSavingData(["uid", "name", "domain", "type", "enable", "required", "tochat", "triggerSend", "triggerSendDeep", "config", "sourceData", "content"])
        delete sheetDataToSave.cellHistory
        delete sheetDataToSave.hashSheet
        sheetDataToSave.sourceData = this.source.data
        sheetDataToSave.content = this.getContent(true)
        return sheetDataToSave
    }

    getReadableJson() {
        return{
            tableName: this.name,
            tableUid: this.uid,
            columns: this.getHeader(),
            content: this.getContent()
        }
    }
    /** _______________________________________ 以下函數不進行外部調用 _______________________________________ */

    #load(target) {
        if (target == null) {
            return this;
        }
        if (typeof target === 'string') {
            let targetSheetData = BASE.sheetsData.context?.find(t => t.uid === target);
            if (targetSheetData?.uid) {
                this.loadJson(targetSheetData)
                return this;
            }
            throw new Error('未找到對應的模板');
        }
        if (typeof target === 'object') {
            if (target.domain === SheetBase.SheetDomain.global) {
                console.log('從模板轉化表格', target, this);
                this.loadJson(target)
                this.domain = 'chat'
                this.uid = `sheet_${SYSTEM.generateRandomString(8)}`;
                this.name = this.name.replace('模板', '表格');
                this.template = target;
                return this
            } else {
                this.loadJson(target)
                return this;
            }
        }
    }
    /**
     * 獲取表格編輯規則提示詞
     * @returns
     */
    #getTableEditRules() {
        const source = this.source;
        if (this.required && this.isEmpty()) return '【增刪改觸發條件】\n插入：' + source.data.initNode + '\n'
        else {
            let editRules = '【增刪改觸發條件】\n'
            if (source.data.insertNode) editRules += ('插入：' + source.data.insertNode + '\n')
            if (source.data.updateNode) editRules += ('更新：' + source.data.updateNode + '\n')
            if (source.data.deleteNode) editRules += ('刪除：' + source.data.deleteNode + '\n')
            return editRules
        }
    }

    /**
     * 初始化hashSheet，只保留表頭
     */
    initHashSheet() {
        this.hashSheet = [this.hashSheet[0].map(uid => uid)];
        this.markPositionCacheDirty();
    }

    /**
     * 根據 "A1" 格式的地址獲取單元格
     * @param {string} address - 例如 "A1", "B2"
     * @returns {Cell|null}
     */
    getCellFromAddress(address) {
        if (typeof address !== 'string' || !/^[A-Z]+\d+$/.test(address)) {
            return null;
        }

        const colStr = address.match(/^[A-Z]+/)[0];
        const rowStr = address.match(/\d+$/)[0];

        const row = parseInt(rowStr, 10) - 1;

        let col = 0;
        for (let i = 0; i < colStr.length; i++) {
            col = col * 26 + (colStr.charCodeAt(i) - 'A'.charCodeAt(0) + 1);
        }
        col -= 1;

        if (row < 0 || col < 0) return null;

        const cellUid = this.hashSheet?.[row]?.[col];
        return cellUid ? this.cells.get(cellUid) : null;
    }
}

/**
 * 獲取制定深度的聊天曆史內容
 * @param {當前聊天文件} chat
 * @param {掃描深度} deep
 * @returns string
 */
function getLatestChatHistory(chat, deep) {
    let filteredChat = chat;

    let collected = "";
    const floors = filteredChat.length
    // 從最新記錄開始逆序遍歷，最大不超過聊天記錄最大樓層
    for (let i = 0; i < Math.min(deep, floors); i++) {
        // 格式化消息並清理標籤
        const currentStr = `${filteredChat[floors - i - 1].mes}`
            .replace(/<tableEdit>[\s\S]*?<\/tableEdit>/g, '');
        collected += currentStr;
    }
    return collected;
}
