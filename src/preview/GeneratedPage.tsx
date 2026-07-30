import type { PageSpec } from '../agent/pageSpec'
import { PageRenderer } from './PageRenderer'

const pageSpec: PageSpec = {
  "schemaVersion": "1",
  "title": "林墨的学术主页",
  "description": "林墨的个人学术主页，展示研究方向、论文项目、学术经历、开源工作与联系方式。",
  "theme": {
    "background": "#ffffff",
    "surface": "#f3f5f4",
    "text": "#17201c",
    "muted": "#66716b",
    "accent": "#234f7a",
    "accentText": "#ffffff",
    "font": "sans"
  },
  "header": {
    "brand": "LIN MO / 林墨",
    "nav": [
      {
        "label": "研究",
        "href": "#work"
      },
      {
        "label": "简介",
        "href": "#about"
      },
      {
        "label": "成果",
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
    "heading": "林墨的学术主页：面向可信软件系统与人机协作的研究实践",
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
      "eyebrow": "研究方向",
      "heading": "近期研究与项目",
      "body": "关注软件工程、开发者工具与智能系统交互，强调可复现方法、系统实现与开放协作。",
      "items": [
        {
          "title": "可信开发者工作流研究",
          "body": "围绕代码审查、任务协同与发布流程，研究如何通过工具设计提升软件交付的可解释性与可靠性。",
          "image": {
            "url": "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1000&q=85",
            "alt": "电脑屏幕上显示数据分析仪表盘"
          }
        },
        {
          "title": "知识组织与学术笔记系统",
          "body": "探索 Markdown、全文检索与双向链接在研究资料管理中的应用，支持长期积累、引用追踪与主题演化分析。",
          "image": {
            "url": "https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1000&q=85",
            "alt": "书桌上的研究笔记与书写工具"
          }
        },
        {
          "title": "服务可观测性与系统监测",
          "body": "构建面向小型研究团队与开源项目的 API 监测工具，用于分析可用性、延迟趋势与故障事件。",
          "image": {
            "url": "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1000&q=85",
            "alt": "数据中心内的服务器设备"
          }
        }
      ]
    },
    {
      "id": "about",
      "type": "split",
      "eyebrow": "个人简介",
      "heading": "以问题驱动的研究与工程实践",
      "body": "我关注现代 Web 系统、开发者工具与人机协作场景中的实际问题，重视研究问题的清晰定义、实验过程的可复现性，以及原型系统对真实使用场景的解释能力。日常使用 TypeScript、React、Node.js 与云原生工具开展系统构建，也持续参与开源协作和技术写作。",
      "image": {
        "url": "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=85",
        "alt": "研究人员在笔记本电脑前进行编程与资料整理"
      },
      "action": {
        "label": "访问 GitHub 主页",
        "href": "https://github.com/"
      },
      "imagePosition": "left"
    },
    {
      "id": "proof",
      "type": "stats",
      "heading": "学术与开源成果",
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
          "label": "研究与开发经验"
        },
        {
          "value": "30+",
          "label": "技术文章与笔记"
        }
      ]
    },
    {
      "id": "contact",
      "type": "cta",
      "heading": "欢迎学术交流与项目合作",
      "body": "如需讨论研究合作、开源项目、论文复现或技术写作，欢迎通过邮件联系。",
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
