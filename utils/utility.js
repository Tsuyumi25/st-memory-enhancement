// 生成或獲取設備ID（從用戶代碼中提取）

function loadFontAwesome() {
    // const fontAwesomeLink = document.createElement('link');
    // fontAwesomeLink.rel = 'stylesheet';
    // fontAwesomeLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css'; // 替換為 Font Awesome CDN 鏈接
    // document.head.appendChild(fontAwesomeLink);
}

export function compareDataDiff(target, source) {
    const diff = {};
    for (const key of Object.keys(target)) {
        if (target[key] !== source[key]) {
            diff[key] = target[key];
        }
    }
    return diff;
}

export function compareDataSame(target, source) {
    const same = {};
    for (const key of Object.keys(target)) {
        if (target[key] === source[key]) {
            same[key] = target[key];
        }
    }
}

export function cssColorToRgba(name, opacity = 1) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).replace(')', `, ${opacity})`);
}

/**
 * 創建一個只讀屬性
 * @param {object} obj 要在其上定義屬性的對象
 * @param {string} propertyName 屬性名稱
 * @param {function} getter 獲取屬性值的函數
 */
export function readonly(obj, propertyName, getter) {
    Object.defineProperty(obj, propertyName, {
        get: getter,
        set(value) {
            throw new Error(`${propertyName} 屬性是隻讀的，不允許寫入。`);
        }
    });
}

let step = 0;  // 保證每次調用該函數時絕對能生成不一樣的隨機數
function stepRandom(bias = step) {
    // console.log('stepRandom');
    let r = 100000 / (100000 / Math.random() + bias++);
    return r;
}

/**
 * 生成一個隨機字符串
 * @description 請注意，該函數不適用於安全敏感的場景，在長度低於 12 時有碰撞的風險
 * @description 在 length = 8 時有 0.000023% (1,000,000次實驗) 的可能性會出現重複
 * @param length
 * @param bias
 * @param characters
 * @returns {string}
 */
export function generateRandomString(length = 12, bias = step, characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789') {
    let result = '';
    for (let i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(stepRandom(bias) * characters.length));
    }
    return result;
}

/**
 * 生成一個隨機數字
 * @description 請注意，該函數不適用於安全敏感的場景，且在 length = 8 時有 0.00005% (1,000,000次實驗) 的可能性會出現重複
 * @param length
 * @param forceLength
 * @returns {number}
 */
export function generateRandomNumber(length = 12, forceLength = true) {
    let randomNumber;

    do {
        randomNumber = Math.floor(stepRandom() * Math.pow(10, length));

        // 如果需要強制長度，確保生成的數字符合要求
        if (forceLength && randomNumber.toString().length < length) {
            randomNumber *= Math.pow(10, length - randomNumber.toString().length);
        }
    } while (forceLength && randomNumber.toString().length !== length);

    return randomNumber;
}

//random一個唯一id加密用
export function generateUid() {
    const rid = `st-${Date.now()}-${generateRandomString(32)}`;
    console.log('生成的唯一ID:', rid);
    return rid;
}

export function generateDeviceId() {
    let deviceId = localStorage.getItem('st_device_id') || generateUid();
    if (!localStorage.getItem('st_device_id')) {
        localStorage.setItem('st_device_id', deviceId);
    }
    return deviceId;
}


let antiShakeTimers = {};
/**
 * 防抖函數，控制某個操作的執行頻率
 * @param {string} uid 唯一標識符，用於區分不同的防抖操作
 * @param {number} interval 時間間隔，單位毫秒，在這個間隔內只允許執行一次
 * @returns {boolean} 如果允許執行返回 true，否則返回 false
 */
export function lazy(uid, interval = 100) {
    if (!antiShakeTimers[uid]) {
        antiShakeTimers[uid] = { lastExecutionTime: 0 };
    }
    const timer = antiShakeTimers[uid];
    const currentTime = Date.now();

    if (currentTime - timer.lastExecutionTime < interval) {
        return false; // 時間間隔太短，防抖，不允許執行
    }

    timer.lastExecutionTime = currentTime;
    return true; // 允許執行
}


/**
 * 使用原生 JavaScript 方法計算字符串的 MD5 哈希值
 * @param {string} string 要計算哈希的字符串
 * @returns {Promise<string>}  返回一個 Promise，resolve 值為十六進制表示的 MD5 哈希字符串
 */
export async function calculateStringHash(string) {
    // 檢查string是否為字符串
    if (typeof string !== 'string') {
        throw new Error('The input value is not a string.');
    }

    // 步驟 1: 將字符串編碼為 Uint8Array
    const textEncoder = new TextEncoder();
    const data = textEncoder.encode(string);

    // 步驟 2: 使用 crypto.subtle.digest 計算哈希值
    // 僅適用於非安全敏感的場景，例如數據校驗。
    const hashBuffer = await crypto.subtle.digest('MD5', data);

    // 步驟 3: 將 ArrayBuffer 轉換為十六進制字符串
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray
        .map(byte => byte.toString(16).padStart(2, '0')) // 將每個字節轉換為兩位十六進制字符串
        .join(''); // 連接成一個完整的十六進制字符串

    return hashHex;
}

