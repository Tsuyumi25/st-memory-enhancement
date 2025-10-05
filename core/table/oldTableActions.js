import {BASE, DERIVED, EDITOR, SYSTEM, USER} from '../manager.js';

/**
 * 將單元格中的逗號替換為/符號
 * @param {string | number} cell
 * @returns 處理後的單元格值
 */
function handleCellValue(cell) {
    if (typeof cell === 'string') {
        return cell.replace(/,/g, "/")
    } else if (typeof cell === 'number') {
        return cell
    }
    return ''
}

/**
 * 在表格末尾插入行
 * @deprecated
 * @param {number} tableIndex 表格索引
 * @param {object} data 插入的數據
 * @returns 新插入行的索引
 */
export function insertRow(tableIndex, data) {
    if (tableIndex == null) return EDITOR.error('insert函數，tableIndex函數為空');
    if (data == null) return EDITOR.error('insert函數，data函數為空');

    // 獲取表格對象，支持新舊系統
    const table = DERIVED.any.waitingTable[tableIndex];

    // 檢查是否為新系統的Sheet對象
    if (table.uid && table.hashSheet) {
        // 新系統：使用Sheet類API
        try {
            // 獲取當前行數（不包括表頭）
            const rowCount = table.hashSheet.length - 1;

            // 在最後一行後面插入新行
            const cell = table.findCellByPosition(0, 0); // 獲取表格源單元格
            cell.newAction('insertDownRow'); // 在最後一行後插入新行

            // 填充數據
            Object.entries(data).forEach(([key, value]) => {
                const colIndex = parseInt(key) + 1; // +1 因為第一列是行索引
                if (colIndex < table.hashSheet[0].length) {
                    const cell = table.findCellByPosition(rowCount + 1, colIndex);
                    if (cell) {
                        cell.data.value = handleCellValue(value);
                    }
                }
            });

            console.log(`插入成功: table ${tableIndex}, row ${rowCount + 1}`);
            return rowCount + 1;
        } catch (error) {
            console.error('插入行失敗:', error);
            return -1;
        }
    } else {
        // 舊系統：保持原有邏輯
        const newRowArray = new Array(table.columns.length).fill("");
        Object.entries(data).forEach(([key, value]) => {
            newRowArray[parseInt(key)] = handleCellValue(value);
        });

        const dataStr = JSON.stringify(newRowArray);
        // 檢查是否已存在相同行
        if (table.content.some(row => JSON.stringify(row) === dataStr)) {
            console.log(`跳過重複插入: table ${tableIndex}, data ${dataStr}`);
            return -1; // 返回-1表示未插入
        }
        table.content.push(newRowArray);
        const newRowIndex = table.content.length - 1;
        console.log(`插入成功 (舊系統): table ${tableIndex}, row ${newRowIndex}`);
        return newRowIndex;
    }
}

/**
 * 刪除行
 * @deprecated
 * @param {number} tableIndex 表格索引
 * @param {number} rowIndex 行索引
 */
export function deleteRow(tableIndex, rowIndex) {
    if (tableIndex == null) return EDITOR.error('delete函數，tableIndex函數為空');
    if (rowIndex == null) return EDITOR.error('delete函數，rowIndex函數為空');

    // 獲取表格對象，支持新舊系統
    const table = DERIVED.any.waitingTable[tableIndex];

    // 檢查是否為新系統的Sheet對象
    if (table.uid && table.hashSheet) {
        // 新系統：使用Sheet類API
        try {
            // 確保行索引有效（考慮表頭行）
            const actualRowIndex = rowIndex + 1; // +1 因為第一行是表頭

            // 檢查行索引是否有效
            if (actualRowIndex >= table.hashSheet.length || actualRowIndex <= 0) {
                console.error(`無效的行索引: ${rowIndex}`);
                return;
            }

            // 獲取要刪除行的單元格並觸發刪除操作
            const cell = table.findCellByPosition(actualRowIndex, 0);
            if (cell) {
                cell.newAction('deleteSelfRow');
                console.log(`刪除成功: table ${tableIndex}, row ${rowIndex}`);
            } else {
                console.error(`未找到行: ${rowIndex}`);
            }
        } catch (error) {
            console.error('刪除行失敗:', error);
        }
    } else {
        // 舊系統：保持原有邏輯
        if (table.content && rowIndex >= 0 && rowIndex < table.content.length) {
            table.content.splice(rowIndex, 1);
            console.log(`刪除成功 (舊系統): table ${tableIndex}, row ${rowIndex}`);
        } else {
            console.error(`刪除失敗 (舊系統): table ${tableIndex}, 無效的行索引 ${rowIndex} 或 content 不存在`);
        }
    }
}

/**
 * 更新單個行的信息
 * @deprecated
 * @param {number} tableIndex 表格索引
 * @param {number} rowIndex 行索引
 * @param {object} data 更新的數據
 */
export function updateRow(tableIndex, rowIndex, data) {
    if (tableIndex == null) return EDITOR.error('update函數，tableIndex函數為空');
    if (rowIndex == null) return EDITOR.error('update函數，rowIndex函數為空');
    if (data == null) return EDITOR.error('update函數，data函數為空');

    // 獲取表格對象，支持新舊系統
    const table = DERIVED.any.waitingTable[tableIndex];

    // 檢查是否為新系統的Sheet對象
    if (table.uid && table.hashSheet) {
        // 新系統：使用Sheet類API
        try {
            // 確保行索引有效（考慮表頭行）
            const actualRowIndex = rowIndex + 1; // +1 因為第一行是表頭

            // 檢查行索引是否有效
            if (actualRowIndex >= table.hashSheet.length || actualRowIndex <= 0) {
                console.error(`無效的行索引: ${rowIndex}`);
                return;
            }

            // 更新行數據
            Object.entries(data).forEach(([key, value]) => {
                const colIndex = parseInt(key) + 1; // +1 因為第一列是行索引
                if (colIndex < table.hashSheet[0].length) {
                    const cell = table.findCellByPosition(actualRowIndex, colIndex);
                    if (cell) {
                        cell.data.value = handleCellValue(value);
                    }
                }
            });

            // 保存更改
            table.save();
            console.log(`更新成功: table ${tableIndex}, row ${rowIndex}`);
        } catch (error) {
            console.error('更新行失敗:', error);
        }
    } else {
        // 舊系統：保持原有邏輯
        if (table.content && table.content[rowIndex]) {
            Object.entries(data).forEach(([key, value]) => {
                table.content[rowIndex][parseInt(key)] = handleCellValue(value);
            });
            console.log(`更新成功 (舊系統): table ${tableIndex}, row ${rowIndex}`);
        } else {
            console.error(`更新失敗 (舊系統): table ${tableIndex}, row ${rowIndex} 不存在或 content 不存在`);
        }
    }
}
