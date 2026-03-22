#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
QQ空间日记备份工具 - 导出为Markdown格式
仅备份日记/日志内容，保存为本地.md文件
"""

import os
import re
import json
import time
import requests
from bs4 import BeautifulSoup
from datetime import datetime
from pathlib import Path

# ==================== 配置区域 ====================
# 在这里填写你的QQ号
QQ_NUMBER = "你的QQ号"

# 输出目录（默认为脚本所在目录下的 qzone_diaries 文件夹）
OUTPUT_DIR = "./qzone_diaries"

# 请求间隔（秒），避免请求过快被限制
REQUEST_DELAY = 1

# 是否下载日记中的图片
DOWNLOAD_IMAGES = True
# =================================================


class QZoneDiaryBackup:
    """QQ空间日记备份工具"""
    
    def __init__(self, qq):
        self.qq = qq
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        })
        self.g_tk = None
        
    def get_gtk(self, cookie_str):
        """从cookie中计算g_tk（用于请求验证）"""
        p = re.compile(r'p_skey=([^;]+)')
        match = p.search(cookie_str)
        if match:
            skey = match.group(1)
            g_tk = 5381
            for ch in skey:
                g_tk += (g_tk << 5) + ord(ch)
            return g_tk & 0x7fffffff
        return None
    
    def login(self):
        """提示用户扫码登录并获取cookie"""
        print("\n" + "="*50)
        print("请按以下步骤完成登录：")
        print("1. 在浏览器中打开 https://user.qzone.qq.com/" + self.qq)
        print("2. 使用手机QQ扫码登录")
        print("3. 登录成功后，按 F12 打开开发者工具")
        print("4. 在 Network 标签页找到任意 qzone 请求")
        print("5. 复制请求头中的 Cookie 完整内容")
        print("="*50)
        
        cookie_str = input("\n请粘贴Cookie内容（直接粘贴后按回车）:\n").strip()
        
        if not cookie_str:
            print("❌ 未输入Cookie，无法继续")
            return False
        
        # 设置Cookie
        for cookie in cookie_str.split(';'):
            if '=' in cookie:
                key, value = cookie.strip().split('=', 1)
                self.session.cookies.set(key, value)
        
        # 计算g_tk
        self.g_tk = self.get_gtk(cookie_str)
        if self.g_tk:
            print("✅ 登录信息验证成功")
            return True
        else:
            print("⚠️ 无法获取p_skey，部分功能可能受限")
            return True  # 即使没有p_skey，也尝试继续
    
    def get_diary_list(self, offset=0, limit=30):
        """获取日记列表"""
        url = "https://user.qzone.qq.com/proxy/domain/ic2.qzone.qq.com/cgi-bin/feeds/feeds_html_module"
        
        params = {
            'uin': self.qq,
            'type': 2,  # 2表示日志类型
            'num': limit,
            'pos': offset,
            'g_tk': self.g_tk,
        }
        
        try:
            response = self.session.get(url, params=params, timeout=15)
            return response.text
        except Exception as e:
            print(f"  获取日记列表失败: {e}")
            return None
    
    def parse_diary_list(self, html):
        """解析日记列表HTML，提取日记ID和标题"""
        diaries = []
        # 匹配日记链接的正则：/blog/数字
        pattern = re.compile(r'/blog/(\d+).*?title="([^"]+)"', re.S)
        matches = pattern.findall(html)
        
        for diary_id, title in matches:
            # 清理标题中的HTML实体
            title = title.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
            diaries.append({
                'id': diary_id,
                'title': title.strip()
            })
        
        return diaries
    
    def get_diary_detail(self, diary_id):
        """获取单篇日记的详细内容"""
        url = f"https://user.qzone.qq.com/{self.qq}/blog/{diary_id}"
        
        try:
            time.sleep(REQUEST_DELAY)  # 请求间隔
            response = self.session.get(url, timeout=15)
            response.encoding = 'utf-8'
            return response.text
        except Exception as e:
            print(f"  获取日记内容失败: {e}")
            return None
    
    def parse_diary_content(self, html):
        """解析日记内容，提取正文和元数据"""
        soup = BeautifulSoup(html, 'html.parser')
        
        # 获取标题
        title_elem = soup.find('title')
        title = "无标题"
        if title_elem:
            title = title_elem.text.strip()
            # 去除QQ空间后缀
            title = title.replace(' - QQ空间', '').strip()
        
        # 获取时间
        pub_time = ""
        time_patterns = [
            re.compile(r'发表于[：\s]*(\d{4}-\d{2}-\d{2})'),
            re.compile(r'<span[^>]*class="time"[^>]*>([^<]+)</span>'),
        ]
        for pattern in time_patterns:
            match = pattern.search(html)
            if match:
                pub_time = match.group(1)
                break
        
        # 获取正文内容 - 多种可能的选择器
        content = ""
        content_selectors = [
            ('div', {'id': 'articleContent'}),
            ('div', {'class': 'blog_content'}),
            ('div', {'class': 'content'}),
            ('div', {'class': 'article-content'}),
            ('div', {'class': 'msg'}),
        ]
        
        for tag, attrs in content_selectors:
            elem = soup.find(tag, attrs)
            if elem:
                content = elem.get_text('\n', strip=True)
                break
        
        # 如果还没找到，尝试用正则提取
        if not content:
            pattern = re.compile(r'<div[^>]*class="(?:content|msg|blog_content)"[^>]*>(.*?)</div>\s*</div>', re.S)
            match = pattern.search(html)
            if match:
                # 移除HTML标签
                content = re.sub(r'<[^>]+>', '', match.group(1)).strip()
        
        return {
            'title': title,
            'pub_time': pub_time,
            'content': content
        }
    
    def save_as_markdown(self, diary, folder):
        """将日记保存为Markdown文件"""
        # 清理标题中的非法字符
        safe_title = re.sub(r'[\\/*?:"<>|]', '_', diary['title'])
        if not safe_title:
            safe_title = f"日记_{diary['id']}"
        
        filename = f"{safe_title}.md"
        filepath = os.path.join(folder, filename)
        
        # 处理重复文件名
        if os.path.exists(filepath):
            filename = f"{safe_title}_{diary['id']}.md"
            filepath = os.path.join(folder, filename)
        
        # 构建Markdown内容
        md_content = f"""---
title: {diary['title']}
date: {diary['pub_time']}
id: {diary['id']}
---

"""
        
        if diary['pub_time']:
            md_content += f"> 发表于 {diary['pub_time']}\n\n"
        
        md_content += diary['content']
        
        # 写入文件
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(md_content)
        
        return filename
    
    def backup_all_diaries(self):
        """备份所有日记的主流程"""
        print("\n🚀 开始备份QQ空间日记...")
        print(f"📁 输出目录: {OUTPUT_DIR}")
        
        # 创建输出目录
        Path(OUTPUT_DIR).mkdir(parents=True, exist_ok=True)
        
        all_diaries = []
        offset = 0
        limit = 30
        page = 1
        
        while True:
            print(f"\n📖 正在获取第{page}页日记列表...")
            html = self.get_diary_list(offset, limit)
            
            if not html:
                print("  ⚠️ 无法获取日记列表，请检查网络或登录状态")
                break
            
            diaries = self.parse_diary_list(html)
            
            if not diaries:
                print("  ✅ 没有更多日记了")
                break
            
            print(f"  找到 {len(diaries)} 篇日记")
            all_diaries.extend(diaries)
            
            # 备份本页的每一篇日记
            for i, diary in enumerate(diaries, 1):
                print(f"  📝 [{i}/{len(diaries)}] 正在备份: {diary['title'][:50]}...")
                
                detail_html = self.get_diary_detail(diary['id'])
                if detail_html:
                    content = self.parse_diary_content(detail_html)
                    if content['content']:
                        filename = self.save_as_markdown(content, OUTPUT_DIR)
                        print(f"     ✅ 已保存: {filename}")
                    else:
                        print(f"     ⚠️ 无法解析内容")
                else:
                    print(f"     ❌ 获取失败")
            
            # 检查是否有下一页
            # 如果当前页数量少于limit，说明是最后一页
            if len(diaries) < limit:
                break
            
            offset += limit
            page += 1
        
        print(f"\n🎉 备份完成！共备份 {len(all_diaries)} 篇日记")
        print(f"📂 文件保存在: {os.path.abspath(OUTPUT_DIR)}")


def main():
    """主函数"""
    print("="*50)
    print("     QQ空间日记备份工具（导出为Markdown）")
    print("="*50)
    
    qq = input(f"请输入QQ号（默认: {QQ_NUMBER}）: ").strip()
    if not qq:
        qq = QQ_NUMBER
    
    if not qq:
        print("❌ 请填写QQ号")
        return
    
    backup = QZoneDiaryBackup(qq)
    
    if backup.login():
        backup.backup_all_diaries()
    else:
        print("❌ 登录失败，请重试")


if __name__ == "__main__":
    main()