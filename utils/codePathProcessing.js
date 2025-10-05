

// 手動定義當前文件的相對路徑
const ROOT_TO_THIS_FILE_PATH = './utils/utility.js';

export function getRelativePositionOfCurrentCode(deep = 1){
    const currentFileAbsolutePath = getStackTracePath(0);
    // 從堆棧中獲取使用此函數的文件名和行號
    const targetAbsolutePath = getStackTracePath(deep);

    // 使用正則表達式移除 targetAbsolutePath 末尾的 :行號:列號 部分
    const cleanTargetAbsolutePath = targetAbsolutePath.replace(/:(\d+):(\d+)$/, '');

    // 獲取根目錄絕對路徑
    const rootDirectoryAbsolutePath = getRootDirectoryAbsolutePath(currentFileAbsolutePath);
    const targetBiasWithRoot = compareRelativePath(rootDirectoryAbsolutePath, targetAbsolutePath); // 仍然使用包含行號的 targetAbsolutePath 來計算相對路徑
    // 獲取目標文件代碼在文件中的位置
    const targetCodePosition = getTargetCodePosition(targetAbsolutePath);

    const r = {
        codeAbsolutePath: targetAbsolutePath, // 使用清理後的絕對路徑
        codeFileAbsolutePath: cleanTargetAbsolutePath, // 使用清理後的絕對路徑
        codeFileRelativePathWithRoot: `./${targetBiasWithRoot}`,
        codePositionInFile: targetCodePosition
    }
    // console.log(r);

    return r;
}

export function getTargetCodePosition(absoluteFilePath) {
    if (!absoluteFilePath) {
        return null;
    }
    const parts = absoluteFilePath.split(':');
    if (parts.length >= 3) {
        return `${parts[parts.length - 2]}:${parts[parts.length - 1]}`;
    }
    return null; // Or handle cases where line and column are not found
}


export function getRootDirectoryAbsolutePath(absoluteFilePath) {
    try {
        const url = new URL(absoluteFilePath);
        const pathname = url.pathname;
        let pathSegments = pathname.split('/').filter(Boolean); // 獲取路徑段數組

        const relativePathSegments = ROOT_TO_THIS_FILE_PATH.split('/').filter(Boolean);
        // 移除 ROOT_TO_THIS_FILE_PATH 中文件名部分，只保留目錄部分
        relativePathSegments.pop(); // 假設最後一個是文件名

        // 計算需要向上回溯的目錄層級
        const upLevels = relativePathSegments.length;

        // 從 pathSegments 尾部移除相應數量的目錄段，得到根目錄的路徑段
        pathSegments = pathSegments.slice(0, pathSegments.length - upLevels);

        const rootPath = '/' + pathSegments.join('/');
        return `${url.protocol}//${url.host}${rootPath}`;

    } catch (error) {
        console.error('Error parsing URL:', error);
        return null;
    }
}

export function getStackTracePath(location = 0) {
    const afterLocation = location + 2;
    const stack = new Error().stack;
    return extractPath(stack.split('\n')[afterLocation].trim());
}

export function extractPath(filePath) {
    if (!filePath) {
        return null; // 或者 "", 根據你的需求處理空輸入
    }
    const match = filePath.match(/\((https?:\/\/[^\)]+)\)/);
    if (match && match[1]) {
        return match[1];
    }
    return null; // 或者 "", 如果沒有找到匹配的路徑
}

export function compareRelativePath(from, to) {
    // 1. 解析URL並提取路徑，去除行號列號
    const fromPath = new URL(from).pathname.split(':')[0]; // 移除 ':行號:列號' 部分
    const toPath = new URL(to).pathname.split(':')[0];

    // 2. 分割路徑
    const fromSegments = fromPath.split('/').filter(Boolean); // filter(Boolean) 移除空字符串
    const toSegments = toPath.split('/').filter(Boolean);

    // 3. 找出共同路徑前綴的長度
    let commonPrefixLength = 0;
    while (
        commonPrefixLength < fromSegments.length &&
        commonPrefixLength < toSegments.length &&
        fromSegments[commonPrefixLength] === toSegments[commonPrefixLength]
        ) {
        commonPrefixLength++;
    }

    // 4. 構建相對路徑
    // const upLevels = fromSegments.length - commonPrefixLength; // 原始計算方式
    const upLevels = Math.max(0, fromSegments.length - commonPrefixLength - 1); // 修正後的計算方式
    const relativeSegments = [];

    // 添加向上返回的 '..'
    for (let i = 0; i < upLevels; i++) {
        relativeSegments.push('..');
    }

    // 添加目標路徑中，除去共同前綴後的剩餘部分
    for (let i = commonPrefixLength; i < toSegments.length; i++) {
        relativeSegments.push(toSegments[i]);
    }

    // 如果相對路徑為空，表示在同一目錄下，返回 './' 或者文件名
    if (relativeSegments.length === 0) {
        const fromFilename = fromSegments[fromSegments.length - 1];
        const toFilename = toSegments[toSegments.length - 1];
        if (fromFilename === toFilename) {
            return './'; // 兩個路徑完全相同
        } else {
            return './' + toFilename; // 同目錄下，但文件名不同，返回 './文件名'
        }
    }

    return relativeSegments.join('/');
}

