import { BASE, DERIVED, EDITOR, SYSTEM, USER } from '../manager.js';
import {SheetBase} from "./base.js";
import {cellStyle} from "./utils.js";

export class SheetTemplate extends SheetBase {
    constructor(target = null) {
        super();
        this.domain = SheetBase.SheetDomain.global
        this.currentPopupMenu = null;           // 用於跟蹤當前彈出的菜單 - 移動到 Sheet (如果需要PopupMenu仍然在Sheet中管理)
        this.element = null;                    // 用於存儲渲染後的 table 元素
        this.lastCellEventHandler = null;       // 保存最後一次使用的 cellEventHandler

        this.#load(target);
    }

    /**
     * 渲染表格
     * @description 接受 cellEventHandler 參數，提供一個 `Cell` 對象作為回調函數參數，用於處理單元格事件
     * @description 可以通過 `cell.parent` 獲取 Sheet 對象，因此不再需要傳遞 Sheet 對象
     * @description 如果不傳遞 cellEventHandler 參數，則使用上一次的 cellEventHandler
     * @param {Function} cellEventHandler
     * */
    renderSheet(cellEventHandler = this.lastCellEventHandler) {
        this.lastCellEventHandler = cellEventHandler;

        if (!this.element) {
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
        }

        // 確保 element 中有 tbody，沒有則創建
        let tbody = this.element.querySelector('tbody');
        if (!tbody) {
            tbody = document.createElement('tbody');
            this.element.appendChild(tbody);
        }
        // 清空 tbody 的內容
        tbody.innerHTML = '';

        // 遍歷 hashSheet，渲染每一個單元格
        this.hashSheet.forEach((rowUids, rowIndex) => {
            if (rowIndex > 0) return;
            const rowElement = document.createElement('tr');
            rowUids.forEach((cellUid, colIndex) => {
                const cell = this.cells.get(cellUid)
                const cellElement = cell.initCellRender(rowIndex, colIndex);
                rowElement.appendChild(cellElement);    // 調用 Cell 的 initCellRender 方法，仍然需要傳遞 rowIndex, colIndex 用於渲染單元格內容
                if (cellEventHandler) {
                    cellEventHandler(cell);
                }
            });
            tbody.appendChild(rowElement); // 將 rowElement 添加到 tbody 中
        });
        return this.element;
    }

    createNewTemplate(column = 2, row = 2, isSave = true) {
        this.init(column, row); // 初始化基本數據結構
        this.uid = `template_${SYSTEM.generateRandomString(8)}`;
        this.name = `新模板_${this.uid.slice(-4)}`;
        this.loadCells();
        isSave && this.save(); // 保存新創建的 Sheet
        return this; // 返回 Sheet 實例自身
    }

    /**
     * 保存表格數據
     * @returns {SheetTemplate}
     */
    save(manualSave = false) {
        let templates = BASE.templates;
        if (!templates) templates = [];
        try {
            const sheetDataToSave = this.filterSavingData();
            if (templates.some(t => t.uid === sheetDataToSave.uid)) {
                templates = templates.map(t => t.uid === sheetDataToSave.uid ? sheetDataToSave : t);
            } else {
                templates.push(sheetDataToSave);
            }
            console.log("保存模板數據", templates)
            USER.getSettings().table_database_templates = templates;
            if(!manualSave) USER.saveSettings();
            return this;
        } catch (e) {
            EDITOR.error(`保存模板失敗`, e.message, e);
            return null;
        }
    }
    /**
     * 刪除表格數據，根據 domain 決定刪除的位置
     * @returns {*}
     */
    delete() {
        let templates = BASE.templates;
        USER.getSettings().table_database_templates = templates.filter(t => t.uid !== this.uid);
        USER.saveSettings();
        return templates;
    }

    /** _______________________________________ 以下函數不進行外部調用 _______________________________________ */

    #load(target) {
        if (target === null) {
            // 創建一個新的空 Sheet
            this.init();
            return this;
        }
        // 從模板庫中加載
        let targetUid = target?.uid || target;
        let targetSheetData = BASE.templates?.find(t => t.uid === targetUid);
        if (targetSheetData?.uid) {
            Object.assign(this, targetSheetData);
            this.loadCells();
            this.markPositionCacheDirty();
            return this;
        }

        throw new Error('未找到對應的模板');
        // if (target instanceof Sheet) {
        //     // 從 Sheet 實例模板化
        //     this.uid = `template_${SYSTEM.generateRandomString(8)}`;
        //     this.name = target.name.replace('表格', '模板');
        //     this.hashSheet = [target.hashSheet[0]];
        //     this.cellHistory = target.cellHistory.filter(c => this.hashSheet[0].includes(c.uid));
        //     this.loadCells();
        //     this.markPositionCacheDirty();
        //     return this;
        // } else {
        //     // 從模板庫中加載
        //     let targetUid = target?.uid || target;
        //     let targetSheetData = BASE.templates?.find(t => t.uid === targetUid);
        //     if (targetSheetData?.uid) {
        //         Object.assign(this, targetSheetData);
        //         this.loadCells();
        //         this.markPositionCacheDirty();
        //         return this;
        //     }
        //
        //     throw new Error('未找到對應的模板');
        // }
    }

}
