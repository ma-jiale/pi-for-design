import type { PageSpec } from '../agent/pageSpec'
import { PageRenderer } from './PageRenderer'

const pageSpec: PageSpec = {
  "schemaVersion": "1",
  "title": "林墨的个人作品集",
  "description": "一个简洁、专业的个人 GitHub Pages 网站，用于展示开源项目、技术能力与联系方式。",
  "theme": {
    "background": "#ffffff",
    "surface": "#f3f5f4",
    "text": "#17201c",
    "muted": "#66716b",
    "accent": "#176b4d",
    "accentText": "#ffffff",
    "font": "sans"
  },
  "header": {
    "brand": "LIN MO / 林墨",
    "nav": [
      {
        "label": "项目",
        "href": "#work"
      },
      {
        "label": "关于",
        "href": "#about"
      },
      {
        "label": "经历",
        "href": "#proof"
      }
    ],
    "action": {
      "label": "联系我",
      "href": "#contact"
    }
  },
  "hero": {
    "eyebrow": "开发者 · 开源贡献者 · 产品构建者",
    "heading": "你好，我是林墨。我用代码把想法变成可靠的产品。",
    "body": "专注于 Web 开发、开发者工具与开源项目，重视清晰的设计、稳定的工程实践，以及真正解决问题的数字体验。",
    "primaryAction": {
      "label": "查看项目",
      "href": "#work"
    },
    "secondaryAction": {
      "label": "访问 GitHub",
      "href": "https://github.com/"
    },
    "image": {
      "url": "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1400&q=85",
      "alt": "桌面上的笔记本电脑正在显示软件开发代码"
    }
  },
  "sections": [
    {
      "id": "work",
      "type": "features",
      "eyebrow": "精选作品",
      "heading": "近期项目",
      "body": "从产品原型到可维护的生产系统，这些项目体现了我解决真实问题的方式。",
      "items": [
        {
          "title": "DevFlow 开发者工作台",
          "body": "整合任务、代码审查与发布状态的轻量工作台，让个人开发者更专注于交付。",
          "image": {
            "url": "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1000&q=85",
            "alt": "电脑屏幕上显示数据仪表盘界面"
          }
        },
        {
          "title": "Open Notes 开源知识库",
          "body": "支持 Markdown、全文检索与双向链接的个人知识管理工具，适合长期积累技术笔记。",
          "image": {
            "url": "https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1000&q=85",
            "alt": "书桌上的笔记本与书写工具"
          }
        },
        {
          "title": "API Monitor 服务监控",
          "body": "面向小型团队的 API 可用性监控工具，提供实时告警、延迟趋势与事件记录。",
          "image": {
            "url": "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1000&q=85",
            "alt": "数据中心内排列整齐的服务器设备"
          }
        }
      ]
    },
    {
      "id": "about",
      "type": "split",
      "eyebrow": "关于我",
      "heading": "在设计思维与工程质量之间找到平衡",
      "body": "我是一名专注于现代 Web 技术的独立开发者，喜欢将复杂需求拆解为清晰、可维护的系统。日常使用 TypeScript、React、Node.js 与云原生工具，也持续参与开源协作和技术写作。",
      "image": {
        "url": "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=85",
        "alt": "开发者在笔记本电脑前进行编程工作"
      },
      "action": {
        "label": "查看 GitHub 主页",
        "href": "https://github.com/"
      },
      "imagePosition": "left"
    },
    {
      "id": "proof",
      "type": "stats",
      "heading": "持续构建，保持开放",
      "items": [
        {
          "value": "20+",
          "label": "开源仓库"
        },
        {
          "value": "1.2k+",
          "label": "GitHub Stars"
        },
        {
          "value": "5年",
          "label": "开发经验"
        },
        {
          "value": "30+",
          "label": "技术文章"
        }
      ]
    },
    {
      "id": "contact",
      "type": "cta",
      "heading": "有一个值得实现的想法？",
      "body": "无论是开源协作、产品开发还是技术交流，都欢迎给我发邮件。",
      "action": {
        "label": "发送邮件",
        "href": "mailto:hello@example.com"
      }
    }
  ],
  "footer": {
    "brand": "LIN MO / 林墨",
    "tagline": "用清晰的设计与可靠的代码创造长期价值。",
    "links": [
      {
        "label": "GitHub",
        "href": "https://github.com/"
      },
      {
        "label": "邮箱",
        "href": "mailto:hello@example.com"
      }
    ],
    "copyright": "© 2025 林墨。基于 GitHub Pages 发布。"
  }
}

export function GeneratedPage() {
  return <PageRenderer spec={pageSpec} />
}
