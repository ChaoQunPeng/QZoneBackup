// QQ 空间日记备份工具 - 内容脚本
// 负责提取日记列表和详细内容

(function() {
    'use strict';

    // 全局状态
    let isExtracting = false;
    let extractedDiaries = [];

    // 从 URL 获取 QQ 号
    function getQQFromURL() {
        const match = window.location.href.match(/user\.qzone\.qq\.com\/(\d+)/);
        return match ? match[1] : null;
    }

    // 计算 g_tk
    function getGTK(cookieStr) {
        const match = cookieStr.match(/p_skey=([^;]+)/);
        if (match) {
            const skey = match[1];
            let hash = 5381;
            for (let i = 0; i < skey.length; i++) {
                hash += (hash << 5) + skey.charCodeAt(i);
            }
            return hash & 0x7fffffff;
        }
        return null;
    }

    // 获取 Cookie
    function getCookie(name) {
        const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
        return match ? match[2] : null;
    }

    // 提取日记列表（从 iframe）
    function extractDiaryList() {
        return new Promise((resolve, reject) => {
            try {
                const iframes = document.getElementsByTagName('iframe');
                let diaryList = [];

                for (let iframe of iframes) {
                    try {
                        const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
                        const links = iframeDoc.querySelectorAll('a[href*="/blog/"]');
                        
                        links.forEach(link => {
                            const href = link.getAttribute('href');
                            const title = link.getAttribute('title') || link.textContent.trim();
                            
                            const match = href.match(/\/blog\/(\d+)/);
                            if (match && title) {
                                diaryList.push({
                                    id: match[1],
                                    title: title.replace(/\s+/g, ' ').trim(),
                                    url: href.startsWith('http') ? href : `https://user.qzone.qq.com${href}`
                                });
                            }
                        });
                    } catch (e) {
                        // 跨域 iframe 无法访问
                    }
                }

                // 去重
                const uniqueMap = new Map();
                diaryList.forEach(diary => {
                    uniqueMap.set(diary.id, diary);
                });

                resolve(Array.from(uniqueMap.values()));
            } catch (error) {
                reject(error);
            }
        });
    }

    // 提取当前日记详情（如果在日记页面）
    function extractDiaryDetail() {
        return new Promise((resolve, reject) => {
            try {
                const qq = getQQFromURL();
                const urlMatch = window.location.pathname.match(/\/blog\/(\d+)/);
                
                if (!urlMatch || !qq) {
                    reject(new Error('不在日记详情页'));
                    return;
                }

                const diaryId = urlMatch[1];
                const title = document.title.replace(' - QQ 空间', '').trim();
                
                // 尝试多种选择器获取内容
                let content = '';
                const selectors = [
                    '#articleContent',
                    '.blog_content',
                    '.content',
                    '.article-content',
                    '.msg',
                    '[id^="articleContent"]',
                    '[class*="content"]'
                ];

                for (let selector of selectors) {
                    const elem = document.querySelector(selector);
                    if (elem) {
                        content = elem.innerText || elem.textContent;
                        break;
                    }
                }

                // 获取发布时间
                let pubTime = '';
                const timePatterns = [
                    /发表于 [：\s]*(\d{4}-\d{2}-\d{2})/,
                    /<span[^>]*class="time"[^>]*>([^<]+)<\/span>/
                ];

                for (let pattern of timePatterns) {
                    const match = document.body.innerHTML.match(pattern);
                    if (match) {
                        pubTime = match[1];
                        break;
                    }
                }

                resolve({
                    id: diaryId,
                    title: title,
                    content: content.trim(),
                    pub_time: pubTime,
                    qq: qq,
                    url: window.location.href
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    // 转换为 Markdown 格式
    function toMarkdown(diary) {
        return `---
title: ${diary.title}
date: ${diary.pub_time || ''}
id: ${diary.id}
qq: ${diary.qq || ''}
url: ${diary.url || ''}
---

${diary.pub_time ? `> 发表于 ${diary.pub_time}\n\n` : ''}${diary.content}`;
    }

    // 下载文件
    function downloadFile(filename, content) {
        const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    // 清理文件名中的非法字符
    function sanitizeFilename(filename) {
        return filename.replace(/[\\/*?:"<>|]/g, '_').replace(/\s+/g, '_');
    }

    // 主提取流程
    async function startExtraction() {
        if (isExtracting) {
            return { success: false, message: '正在提取中，请稍候...' };
        }

        isExtracting = true;
        const qq = getQQFromURL();

        if (!qq) {
            isExtracting = false;
            return { success: false, message: '请在 QQ 空间页面运行此脚本' };
        }

        try {
            // 检查是否在日记列表页
            const isInListPage = window.location.pathname === `/${qq}/main` || 
                                window.location.pathname === `/${qq}/`;
            
            if (isInListPage) {
                // 在主页，提取日记列表
                const diaries = await extractDiaryList();
                
                if (diaries.length === 0) {
                    isExtracting = false;
                    return { success: false, message: '未找到日记列表，请确保已登录并访问正确的页面' };
                }

                extractedDiaries = diaries;
                
                return {
                    success: true,
                    message: `找到 ${diaries.length} 篇日记`,
                    data: diaries,
                    type: 'list'
                };
            } else {
                // 在日记详情页，提取单篇日记
                const diary = await extractDiaryDetail();
                const markdown = toMarkdown(diary);
                const filename = `${sanitizeFilename(diary.title)}.md`;
                
                downloadFile(filename, markdown);
                
                isExtracting = false;
                return {
                    success: true,
                    message: '日记已导出为 Markdown',
                    data: diary,
                    type: 'single',
                    filename: filename
                };
            }
        } catch (error) {
            isExtracting = false;
            return {
                success: false,
                message: `提取失败：${error.message}`
            };
        }
    }

    // 批量下载所有日记
    async function batchDownload() {
        if (extractedDiaries.length === 0) {
            return { success: false, message: '请先提取日记列表' };
        }

        const results = [];
        for (let i = 0; i < extractedDiaries.length; i++) {
            const diary = extractedDiaries[i];
            try {
                // 打开日记详情页
                const newWindow = window.open(diary.url, '_blank');
                
                // 等待页面加载并提取内容（需要用户手动操作）
                results.push({
                    id: diary.id,
                    title: diary.title,
                    status: 'pending',
                    note: '请在新打开的页面中再次点击扩展图标提取内容'
                });

                // 延迟打开下一篇，避免浏览器拦截
                if (i < extractedDiaries.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }
            } catch (error) {
                results.push({
                    id: diary.id,
                    title: diary.title,
                    status: 'error',
                    error: error.message
                });
            }
        }

        return {
            success: true,
            message: `开始批量下载，共 ${results.length} 篇日记`,
            data: results
        };
    }

    // 监听来自 popup 的消息
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        console.log('收到消息:', request);

        switch (request.action) {
            case 'startExtraction':
                startExtraction().then(response => {
                    sendResponse(response);
                }).catch(error => {
                    sendResponse({
                        success: false,
                        message: error.message
                    });
                });
                return true; // 保持消息通道开启

            case 'batchDownload':
                batchDownload().then(response => {
                    sendResponse(response);
                });
                return true;

            case 'getStatus':
                sendResponse({
                    isExtracting: isExtracting,
                    diaryCount: extractedDiaries.length,
                    currentQQ: getQQFromURL()
                });
                return true;

            default:
                sendResponse({ success: false, message: '未知操作' });
        }
    });

    // 页面加载时自动检测
    console.log('QQ 空间日记备份工具已加载');
})();
