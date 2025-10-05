import {Cell} from "./cell.js";
import {filterSavingData} from "./utils.js";

const SheetDomain = {
    global: 'global',
    role: 'role',
    chat: 'chat',
}
const SheetType = {
    free: 'free',
    dynamic: 'dynamic',
    fixed: 'fixed',
    static: 'static',
}
const customStyleConfig = {
    mode: 'regex',
    basedOn: 'html',
    regex: '/(^[\\s\\S]*$)/g',
    replace: `$1`,
    replaceDivide: '',  //用於臨時保存分離後的css代碼
}

export class SheetBase {
    static SheetDomain = SheetDomain;
    static SheetType = SheetType;

    constructor() {
        // 以下為基本屬性
        this.uid = '';
        this.name = '';
        this.domain = '';
        this.type = SheetType.dynamic;
        this.enable = true;                     // 用於標記是否啟用
        this.required = false;                  // 用於標記是否必填
        this.tochat = true;                     // 用於標記是否發送到聊天
        this.triggerSend = false;               // 用於標記是否觸發發送給AI
        this.triggerSendDeep = 1;               // 用於記錄觸發發送的深度

        // 以下為持久化數據
        this.cellHistory = [];                  // cellHistory 持久保持，只增不減
        this.hashSheet = [];                    // 每回合的 hashSheet 結構，用於渲染出表格

        this.config = {
            // 以下為其他的屬性
            toChat: true,                     // 用於標記是否發送到聊天
            useCustomStyle: false,            // 用於標記是否使用自定義樣式
            triggerSendToChat: false,            // 用於標記是否觸發發送到聊天
            alternateTable: false,            // 用於標記是否該表格是否參與穿插模式，同時可暴露原設定層級
            insertTable: false,                  // 用於標記是否需要插入表格，默認為false，不插入表格
            alternateLevel: 0,                     // 用於標記是穿插併到一起,為0表示不穿插，大於0按同層級穿插
            skipTop: false,                     // 用於標記是否跳過表頭
            selectedCustomStyleKey: '',       // 用於存儲選中的自定義樣式，當selectedCustomStyleUid沒有值時，使用默認樣式
            customStyles: {'自定義樣式': {...customStyleConfig}},                 // 用於存儲自定義樣式
        }

        // 臨時屬性
        this.tableSheet = [];                        // 用於存儲表格數據，以便進行合併和穿插

        // 以下為派生數據
        this.cells = new Map();                 // cells 在每次 Sheet 初始化時從 cellHistory 加載
        this.data = new Proxy({}, {     // 用於存儲用戶自定義的表格數據
            get: (target, prop) => {
                return this.source.data[prop];
            },
            set: (target, prop, value) => {
                this.source.data[prop] = value;
                return true;
            },
        });
        this._cellPositionCacheDirty = true;    // 用於標記是否需要重新計算 sheetCellPosition
        this.positionCache = new Proxy(new Map(), {
            get: (map, uid) => {
                if (this._cellPositionCacheDirty || !map.has(uid)) {
                    map.clear();
                    this.hashSheet.forEach((row, rowIndex) => {
                        row.forEach((cellUid, colIndex) => {
                            map.set(cellUid, [rowIndex, colIndex]);
                        });
                    });
                    this._cellPositionCacheDirty = false;   // 更新完成，標記為乾淨
                    console.log('重新計算 positionCache: ', map);
                }
                return map.get(uid);
            },
        });
    }
    get source() {
        return this.cells.get(this.hashSheet[0][0]);
    }

    markPositionCacheDirty() {
        this._cellPositionCacheDirty = true;
        // console.log(`標記 Sheet: ${this.name} (${this.uid}) 的 positionCache 為髒`);
    }

    init(column = 2, row = 2) {
        this.cells = new Map();
        this.cellHistory = [];
        this.hashSheet = [];

        // 初始化 hashSheet 結構
        const r = Array.from({ length: row }, (_, i) => Array.from({ length: column }, (_, j) => {
            let cell = new Cell(this);
            this.cells.set(cell.uid, cell);
            this.cellHistory.push(cell);
            if (i === 0 && j === 0) {
                cell.type = Cell.CellType.sheet_origin;
            } else if (i === 0) {
                cell.type = Cell.CellType.column_header;
            } else if (j === 0) {
                cell.type = Cell.CellType.row_header;
            }
            return cell.uid;
        }));
        this.hashSheet = r;

        return this;
    };

    rebuildHashSheetByValueSheet(valueSheet) {
        const cols = valueSheet[0].length
        const rows = valueSheet.length
        const usedCellUids = []; // 跟蹤已使用的單元格uid
        const newHashSheet = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => {
            const value = valueSheet[i][j] || '';
            const cellType = this.getCellTypeByPosition(i, j);
            // 如果存在相同值的單元格，則複用該單元格，但排除已使用的單元格
            const oldCell = this.findCellByValue(valueSheet[i][j] || '', cellType, usedCellUids)
            if (oldCell) {
                usedCellUids.push(oldCell.uid); // 標記為已使用
                return oldCell.uid; // 複用已有單元格
            }
            const cell = new Cell(this);
            this.cells.set(cell.uid, cell);
            this.cellHistory.push(cell);
            cell.data.value = valueSheet[i][j] || ''; // 設置單元格的值
            if (i === 0 && j === 0) {
                cell.type = Cell.CellType.sheet_origin;
            } else if (i === 0) {
                cell.type = Cell.CellType.column_header;
            } else if (j === 0) {
                cell.type = Cell.CellType.row_header;
            }
            usedCellUids.push(cell.uid); // 標記新創建的單元格為已使用
            return cell.uid;
        }));
        this.hashSheet = newHashSheet
        return this
    }

    loadJson(json) {
        Object.assign(this, JSON.parse(JSON.stringify(json)));
        if(this.cellHistory.length > 0) this.loadCells()
        if(this.content) this.rebuildHashSheetByValueSheet(this.content)
        if(this.sourceData) this.source.data = this.sourceData

        this.markPositionCacheDirty();
    }

    getCellTypeByPosition(rowIndex, colIndex) {
        if (rowIndex === 0 && colIndex === 0) {
            return Cell.CellType.sheet_origin;
        }
        if (rowIndex === 0) {
            return Cell.CellType.column_header;
        }
        if (colIndex === 0) {
            return Cell.CellType.row_header;
        }
        return Cell.CellType.cell;
    }

    loadCells() {
        // 從 cellHistory 遍歷加載 Cell 對象
        try {
            this.cells = new Map(); // 初始化 cells Map
            this.cellHistory?.forEach(c => { // 從 cellHistory 加載 Cell 對象
                const cell = new Cell(this);
                Object.assign(cell, c);
                this.cells.set(cell.uid, cell);
            });
        } catch (e) {
            console.error(`加載失敗：${e}`);
            return false;
        }

        // 重新標記cell類型
        try {
            if (this.hashSheet && this.hashSheet.length > 0) {
                this.hashSheet.forEach((rowUids, rowIndex) => {
                    rowUids.forEach((cellUid, colIndex) => {
                        let cell = this.cells.get(cellUid);
                        if (!cell) {
                            cell = new Cell(this);
                            cell.uid = cellUid;
                            cell.data.value = '空數據'
                            this.cells.set(cell.uid, cell);
                        }
                        if (rowIndex === 0 && colIndex === 0) {
                            cell.type = Cell.CellType.sheet_origin;
                        } else if (rowIndex === 0) {
                            cell.type = Cell.CellType.column_header;
                        } else if (colIndex === 0) {
                            cell.type = Cell.CellType.row_header;
                        } else {
                            cell.type = Cell.CellType.cell;
                        }
                    });
                });
            }
        } catch (e) {
            console.error(`加載失敗：${e}`);
            return false;
        }
    }

    findCellByValue(value, cellType = null, excludeUids = []) {
        const cell = this.cellHistory.find(cell => 
            cell.data.value === value && 
            (cellType === null || cell.type === cellType) &&
            !excludeUids.includes(cell.uid)
        );
        if (!cell) {
            return null;
        }
        return cell;
    }

    findCellByPosition(rowIndex, colIndex) {
        if (rowIndex < 0 || colIndex < 0 || rowIndex >= this.hashSheet.length || colIndex >= this.hashSheet[0].length) {
            console.warn('無效的行列索引');
            return null;
        }
        const hash = this.hashSheet[rowIndex][colIndex]
        const target = this.cells.get(hash) || null;
        if (!target) {
            const cell = new Cell(this);
            cell.data.value = '空數據';
            cell.type = colIndex === 0 ? Cell.CellType.row_header : rowIndex === 0 ? Cell.CellType.column_header : Cell.CellType.cell;
            cell.uid = hash;
            this.cells.set(cell.uid, cell);
            return cell;
        }
        console.log('找到單元格',target);
        return target;
    }
    /**
     * 通過行號獲取行的所有單元格
     * @param {number} rowIndex
     * @returns cell[]
     */
    getCellsByRowIndex(rowIndex) {
        if (rowIndex < 0 || rowIndex >= this.hashSheet.length) {
            console.warn('無效的行索引');
            return null;
        }
        return this.hashSheet[rowIndex].map(uid => this.cells.get(uid));
    }
    /**
     * 獲取表格csv格式的內容
     * @returns
     */
    getSheetCSV( removeHeader = true,key = 'value') {
        if (this.isEmpty()) return '（此表格當前為空）\n'
        console.log("測試獲取map", this.cells)
        const content = this.hashSheet.slice(removeHeader?1:0).map((row, index) => row.map(cellUid => {
            const cell = this.cells.get(cellUid)
            if (!cell) return ""
            return cell.type === Cell.CellType.row_header ? index : cell.data[key]
        }).join(',')).join('\n');
        return content + "\n";
    }
    /**
     * 表格是否為空
     * @returns 是否為空
     */
    isEmpty() {
        return this.hashSheet.length <= 1;
    }

    filterSavingData(key, withHead = false) {
        return filterSavingData(this, key, withHead)
    }

    getRowCount() {
        return this.hashSheet.length;
    }

    /**
     * 獲取表頭數組（兼容舊數據）
     * @returns {string[]} 表頭數組
     */
    getHeader() {
        const header = this.hashSheet[0].slice(1).map(cellUid => {
            const cell = this.cells.get(cellUid);
            return cell ? cell.data.value : '';
        });
        return header;
    }
}
