import { USER } from "../core/manager.js";

/**
 * 替換字符串中的user標籤
 */
export function replaceUserTag(str) {
    if (str == null) return ''; // 處理 null 或 undefined
    if (typeof str !== 'string') {
        console.warn('非字符串輸入:', str);
        str = String(str); // 強制轉換為字符串
    }
    return str.replace(/<user>/g, USER.getContext().name1);
}

/**
 * 將單元格中的逗號替換為/符號
 * @param {string | number} cell
 * @returns 處理後的單元格值
 */
export function handleCellValue(cell) {
    if (typeof cell === 'string') {
        return cell.replace(/,/g, "/")
    } else if (typeof cell === 'number') {
        return cell
    }
    return ''
}

/**
 * 截斷最後的括號後的內容
 * @param {string} str
 * @returns {string} 處理後的字符串
 */
export function truncateAfterLastParenthesis(str) {
    const lastIndex = str.lastIndexOf(')');
    if (lastIndex !== -1) {
        return str.slice(0, lastIndex).trim();
    }
    return str.trim();
}

/**
 * 解析字符串字典為對象
 * @param {*} str
 * @returns object
 */
export function parseLooseDict(str) {
    const result = {};
    const content = str.replace(/\s+/g, '').replace(/\\"/g, '"').slice(1, -1);
    console.log("解析",content)
    let i = 0;
    const len = content.length;

    while (i < len) {
        // 讀取 key
        let key = '';
        while (i < len && content[i] !== ':') {
            key += content[i++];
        }
        key = key.trim().replace(/^["']|["']$/g, ''); // 去除引號
        i++; // 跳過冒號

        // 讀取 value
        let value = '';
        let quoteChar = null;
        let inString = false;

        // 判斷起始引號（可以沒有）
        if (content[i] === '"' || content[i] === "'") {
            quoteChar = content[i];
            inString = true;
            i++;
        }

        while (i < len) {
            const char = content[i];

            if (inString) {
                // 如果遇到嵌套引號，替換為另一種
                if (char === quoteChar) {
                    if (content[i + 1] === ','||content[i + 1] == null) {
                        i++; // 跳過結尾引號
                        break;
                    } else {
                        value += char === '"' ? "'" : '"'
                        i++;
                        continue;
                    }
                }

                value += char;
            } else {
                // 無引號字符串，直到逗號結束
                if (char === ',') break;
                value += char;
            }

            i++;
        }

        result[key] = value.trim().replace(/,/g, '/'); // 替換逗號

        // 跳過分隔符和空格
        while (i < len && (content[i] === ',' || content[i] === ' ')) {
            i++;
        }
    }
    console.log('解析後的對象:', result);

    return result;
}

/**
 * 手動解析純 JSON 字符串，處理嵌套引號
 * @param {string} jsonStr - JSON 字符串
 * @returns {any} 解析後的對象
 */
export function parseManualJson(jsonStr) {
    if (!jsonStr || typeof jsonStr !== 'string') {
        throw new Error('輸入必須是有效的字符串');
    }

    const str = jsonStr.trim();
    let index = 0;

    function parseValue() {
        skipWhitespace();
        
        const char = str[index];
        
        if (char === '{') {
            return parseObject();
        } else if (char === '[') {
            return parseArray();
        } else if (char === '"' || char === "'") {
            return parseString();
        } else if (char === 't' || char === 'f') {
            return parseBoolean();
        } else if (char === 'n') {
            return parseNull();
        } else if (char === '-' || (char >= '0' && char <= '9')) {
            return parseNumber();
        } else {
            throw new Error(`意外字符 '${char}' 在位置 ${index}`);
        }
    }

    function parseObject() {
        const obj = {};
        index++; // 跳過 '{'
        skipWhitespace();

        if (str[index] === '}') {
            index++; // 跳過 '}'
            return obj;
        }

        while (index < str.length) {
            // 解析 key
            const key = parseString();
            skipWhitespace();

            if (str[index] !== ':') {
                throw new Error(`期望 ':' 在位置 ${index}`);
            }
            index++; // 跳過 ':'
            skipWhitespace();

            // 解析 value
            const value = parseValue();
            obj[key] = value;

            skipWhitespace();

            if (str[index] === '}') {
                index++; // 跳過 '}'
                break;
            } else if (str[index] === ',') {
                index++; // 跳過 ','
                skipWhitespace();
            } else {
                throw new Error(`期望 ',' 或 '}' 在位置 ${index}`);
            }
        }

        return obj;
    }

    function parseArray() {
        const arr = [];
        index++; // 跳過 '['
        skipWhitespace();

        if (str[index] === ']') {
            index++; // 跳過 ']'
            return arr;
        }

        while (index < str.length) {
            const value = parseValue();
            arr.push(value);

            skipWhitespace();

            if (str[index] === ']') {
                index++; // 跳過 ']'
                break;
            } else if (str[index] === ',') {
                index++; // 跳過 ','
                skipWhitespace();
            } else {
                throw new Error(`期望 ',' 或 ']' 在位置 ${index}`);
            }
        }

        return arr;
    }

    function parseString() {
        const quoteChar = str[index]; // '"' 或 "'"
        if (quoteChar !== '"' && quoteChar !== "'") {
            throw new Error(`期望引號在位置 ${index}`);
        }

        index++; // 跳過起始引號
        let result = '';

        while (index < str.length) {
            const char = str[index];

            if (char === quoteChar) {
                // 檢查是否是轉義的引號
                if (index + 1 < str.length && str[index + 1] === quoteChar) {
                    // 嵌套引號處理：連續兩個相同引號當作一個引號
                    result += char;
                    index += 2; // 跳過兩個引號
                    continue;
                } else {
                    // 結束引號
                    index++; // 跳過結束引號
                    break;
                }
            } else if (char === '\\') {
                // 處理轉義字符
                index++;
                if (index >= str.length) {
                    throw new Error('意外的字符串結束');
                }
                
                const nextChar = str[index];
                switch (nextChar) {
                    case '"':
                    case "'":
                    case '\\':
                    case '/':
                        result += nextChar;
                        break;
                    case 'b':
                        result += '\b';
                        break;
                    case 'f':
                        result += '\f';
                        break;
                    case 'n':
                        result += '\n';
                        break;
                    case 'r':
                        result += '\r';
                        break;
                    case 't':
                        result += '\t';
                        break;
                    case 'u':
                        // Unicode 轉義
                        if (index + 4 >= str.length) {
                            throw new Error('不完整的 Unicode 轉義');
                        }
                        const unicode = str.substr(index + 1, 4);
                        result += String.fromCharCode(parseInt(unicode, 16));
                        index += 4;
                        break;
                    default:
                        result += nextChar;
                }
                index++;
            } else {
                result += char;
                index++;
            }
        }

        // 替換逗號為斜槓（類似原函數的處理）
        return result.replace(/,/g, '/');
    }

    function parseNumber() {
        let numStr = '';
        
        if (str[index] === '-') {
            numStr += str[index++];
        }

        while (index < str.length && str[index] >= '0' && str[index] <= '9') {
            numStr += str[index++];
        }

        if (str[index] === '.') {
            numStr += str[index++];
            while (index < str.length && str[index] >= '0' && str[index] <= '9') {
                numStr += str[index++];
            }
        }

        if (str[index] === 'e' || str[index] === 'E') {
            numStr += str[index++];
            if (str[index] === '+' || str[index] === '-') {
                numStr += str[index++];
            }
            while (index < str.length && str[index] >= '0' && str[index] <= '9') {
                numStr += str[index++];
            }
        }

        return parseFloat(numStr);
    }

    function parseBoolean() {
        if (str.substr(index, 4) === 'true') {
            index += 4;
            return true;
        } else if (str.substr(index, 5) === 'false') {
            index += 5;
            return false;
        } else {
            throw new Error(`無效的布爾值在位置 ${index}`);
        }
    }

    function parseNull() {
        if (str.substr(index, 4) === 'null') {
            index += 4;
            return null;
        } else {
            throw new Error(`無效的 null 值在位置 ${index}`);
        }
    }

    function skipWhitespace() {
        while (index < str.length && /\s/.test(str[index])) {
            index++;
        } 
    }

    try {
        const result = parseValue();
        skipWhitespace();
        
        if (index < str.length) {
            throw new Error(`解析完成後還有多餘字符在位置 ${index}`);
        }
        
        console.log('手動解析 JSON 成功:', result);
        return result;
    } catch (error) {
        console.error('JSON 解析錯誤:', error.message);
        throw error;
    }
}

/**
 * 安全的 JSON 解析函數，從文本中提取所有 JSON 數組
 * @param {string} jsonStr - 包含 JSON 數組的字符串
 * @returns {Array} 解析後的 JSON 數組列表
 */
export function safeParse(jsonStr) {
    if (!jsonStr || typeof jsonStr !== 'string') {
        throw new Error('輸入必須是有效的字符串');
    }

    const results = [];
    let startIndex = 0;

    // 查找所有的 JSON 數組
    while (startIndex < jsonStr.length) {
        const bracketStart = jsonStr.indexOf('[', startIndex);
        if (bracketStart === -1) {
            break; // 沒有更多的 [ 了
        }

        // 找到對應的 ] 
        let bracketEnd = -1;
        let bracketCount = 0;
        let inString = false;
        let escapeNext = false;

        for (let i = bracketStart; i < jsonStr.length; i++) {
            const char = jsonStr[i];

            if (escapeNext) {
                escapeNext = false;
                continue;
            }

            if (char === '\\') {
                escapeNext = true;
                continue;
            }

            if (char === '"' || char === "'") {
                inString = !inString;
                continue;
            }

            if (!inString) {
                if (char === '[') {
                    bracketCount++;
                } else if (char === ']') {
                    bracketCount--;
                    if (bracketCount === 0) {
                        bracketEnd = i;
                        break;
                    }
                }
            }
        }

        if (bracketEnd !== -1) {
            // 提取JSON數組字符串
            const jsonArrayStr = jsonStr.substring(bracketStart, bracketEnd + 1);
            console.log('發現JSON數組:', jsonArrayStr);

            try {
                // 優先使用原生 JSON.parse
                const parsed = JSON.parse(jsonArrayStr);
                results.push(parsed);
                console.log('成功解析JSON數組:', parsed);
            } catch (error) {
                console.warn('原生 JSON.parse 失敗，嘗試手動解析:', error.message);
                try {
                    const parsed = parseManualJson(jsonArrayStr);
                    results.push(parsed);
                    console.log('手動解析成功:', parsed);
                } catch (manualError) {
                    console.error('手動解析也失敗:', manualError.message);
                    // 繼續查找下一個數組，不拋出錯誤
                }
            }

            startIndex = bracketEnd + 1;
        } else {
            // 沒有找到匹配的 ]，跳過這個 [
            startIndex = bracketStart + 1;
        }
    }

    if (results.length === 0) {
        console.warn('未找到有效的JSON數組');
        return [];
    }

    console.log(`總共解析出 ${results.length} 個JSON數組:`, results);
    return results;
}