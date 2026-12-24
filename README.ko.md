# SuperFlag

**AI에게 필요한 지시문을 필요한 순간에만 불러옵니다.** 요청에 `--analyze` 같은 플래그를 붙이면 모델이 MCP 도구로 그 플래그의 지시문만 가져옵니다. 나머지 지시문은 컨텍스트를 차지하지 않습니다.

[![npm](https://img.shields.io/npm/v/@superclaude-org/superflag)](https://www.npmjs.com/package/@superclaude-org/superflag)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6)
[![License: MIT](https://img.shields.io/badge/License-MIT-lightgrey)](LICENSE)

[English README](README.md) · [변경 기록](CHANGELOG.ko.md)

```
이 버그 고쳐 줘 --analyze --strict
이 모듈 리팩터링해 줘 --auto
```

## 왜 만들었나

지시문을 자세히 쓰면 답이 좋아지지만 한계가 있습니다. 길어질수록 모델이 빠뜨리는 지시가 늘고, 간단한 요청에도 매번 전부를 읽히게 됩니다. SuperFlag는 지시문을 대화 밖에 두고, 요청에 맞는 것만 가져오게 합니다.

## 구조

<img src="docs/architecture-ko.png" width="520" alt="UserPromptSubmit 훅이 입력에서 플래그를 찾아 get_directives를 부르라고 안내하고, LLM이 MCP 서버를 호출해 flags.yaml에서 그 지시문만 가져오는 구조">

| 구성 요소 | 하는 일 | 기술 |
|---|---|---|
| MCP 서버 | 플래그 이름을 받아 지시문을 돌려줌 | TypeScript, MCP SDK, stdio |
| `UserPromptSubmit` 훅 | 입력에서 플래그를 찾아 도구 호출을 안내 (Claude Code) | Python |
| `SUPERFLAG.md` | 모델이 늘 보는 목록. 플래그 이름과 한 줄 설명만 담음 | Markdown. `CLAUDE.md`, `GEMINI.md`에서 참조 |
| `flags.yaml` | 플래그 21개의 지시문 전체 | YAML. `~/.superflag/`에 저장 |

Gemini CLI와 Continue에는 훅이 없습니다. `SUPERFLAG.md`나 `config.yaml`의 규칙이 도구를 부르라고 알려 줍니다.

### 이 설계에 이른 과정

<img src="docs/steps-ko.png" width="520" alt="전부 넣기, 임베딩 검색으로 넣기, LLM이 MCP로 꺼내기로 바뀐 과정">

- **임베딩 검색은 엉뚱한 것까지 골랐습니다.** 바로 앞의 설계는 요청과 비슷한 지시문을 자동으로 골랐습니다. 말만 비슷한 지시가 섞였고, 쓰는 사람마다 임베딩 모델을 설치해야 하는 부담도 있었습니다.
- **대화를 가장 잘 아는 것은 모델입니다.** 그래서 모델이 고릅니다. 이름과 한 줄 설명만 보고, 전체 내용이 필요하면 `get_directives`를 부릅니다.
- **훅이 도구 호출을 챙깁니다.** 요청에 플래그가 있으면 도구를 부르라는 안내를 그 요청에 덧붙입니다.
- **같은 지시문을 두 번 보내지 않습니다.** 서버가 세션에서 쓰는 플래그를 기억하고, 다시 부르면 짧은 안내만 돌려줍니다. `--reset`으로 비울 수 있습니다.

SuperFlag는 2025년 9월 12일에 Context Engine MCP라는 이름으로 처음 공개했습니다. Anthropic이 2025년 10월 16일에 발표한 Agent Skills도 같은 방향입니다. 이름과 짧은 설명을 먼저 보여 주고, 필요할 때 전체 내용을 읽습니다.

## 설치

```bash
npm install -g @superclaude-org/superflag
superflag install          # 쓸 도구를 고른다
```

| 명령 | 도구 | 설정하는 것 |
|---|---|---|
| `superflag install cc` | Claude Code | `~/.claude/SUPERFLAG.md`, `CLAUDE.md`의 참조 한 줄, 훅 `~/.claude/hooks/superflag.py` |
| `superflag install gemini` | Gemini CLI | `~/.gemini/SUPERFLAG.md`, `GEMINI.md`의 참조 한 줄, `settings.json`의 항목 |
| `superflag install cn` | Continue | `~/.continue/config.yaml`의 규칙, `~/.continue/mcpServers/superflag.yaml` |
| `superflag install all` | 모두 | |

MCP 서버 등록도 함께 합니다. 설치한 뒤 쓰던 도구를 다시 켭니다. Node.js 18 이상이 필요하고, Claude Code의 훅에는 Python 3과 PyYAML이 필요합니다(`python3 -m pip install pyyaml`).

<details>
<summary>MCP 서버를 직접 등록하기</summary>

**Claude Code**

```bash
claude mcp add superflag npx @superclaude-org/superflag@latest -s user
```

**Gemini CLI** (`~/.gemini/settings.json`)

```json
{
  "mcpServers": {
    "superflag": {
      "type": "stdio",
      "command": "npx",
      "args": ["@superclaude-org/superflag@latest"],
      "env": {}
    }
  }
}
```

**Continue** (`~/.continue/mcpServers/superflag.yaml`)

```yaml
name: SuperFlag
command: npx
args:
  - '@superclaude-org/superflag@latest'
env: {}
```

</details>

## 쓰는 법

요청 어디에든 플래그를 붙입니다.

```
이 버그 고쳐 줘 --analyze --strict
문서 써 줘 --save --explain
이 함수 빠르게 만들어 줘 --performance --lean
에이전트 셋으로 만들어 줘 --team-3 --todo
```

| 이렇게 쓰면 | 이렇게 됩니다 |
|---|---|
| `--auto` | 모델이 플래그를 고릅니다 |
| `--auto --strict` | `--strict`를 적용하고, 모델이 더할 수 있습니다 |
| `--strict` | `--strict`만 적용합니다 |
| `--reset --todo` | 세션의 플래그를 비운 뒤 `--todo`를 불러옵니다 |

다른 일로 넘어갈 때나, `/clear`나 `/compact` 뒤처럼 지시문이 대화에서 사라졌을 때 `--reset`을 씁니다.

### 플래그 21개

#### 분석과 개선
| 플래그 | 하는 일 |
|------|---------|
| `--analyze` | 서로 다른 관점 세 가지 이상에서 근거를 들어 분석한다 |
| `--performance` | 먼저 측정하고, 효과가 큰 곳부터 빠르게 만든다 |
| `--refactor` | 시험을 돌려 가며 작은 단위로 안전하게 고친다 |
| `--strict` | 확인한 것만 말하고 오류를 남기지 않는다 |
| `--lean` | 기능을 지키면서 군더더기 없이 구현한다 |

#### 조사와 문서
| 플래그 | 하는 일 |
|------|---------|
| `--discover` | 대안을 세 가지 이상 비교한 뒤 정한다 |
| `--explain` | 큰 그림에서 세부로 차례로 설명한다 |
| `--save` | 다음에 이어서 할 수 있게 작업 맥락을 적어 둔다 |
| `--load` | 적어 둔 맥락을 읽고 git의 실제 상태와 맞춰 본다 |

#### 작업 진행
| 플래그 | 하는 일 |
|------|---------|
| `--team` | 여러 에이전트로 나눠 일한다. `--team-3`처럼 수를 정할 수 있다 |
| `--skill` | 작업에 맞는 스킬을 골라 쓴다 |
| `--todo` | 범위를 정해 할 일 목록으로 진행을 보여 준다 |
| `--seq` | 의존 관계 순서대로, 단계마다 확인하며 진행한다 |
| `--collab` | 근거와 수치로 의견을 검토하며 함께 일한다 |

#### 결과물
| 플래그 | 하는 일 |
|------|---------|
| `--concise` | 정확함을 지키면서 간결하게 쓴다 |
| `--git` | 이유를 적은 작은 단위의 커밋을 만든다 |
| `--readonly` | 아무것도 고치지 않고 분석만 한다 |

#### 확인과 개선
| 플래그 | 하는 일 |
|------|---------|
| `--integrity` | 주장마다 확인한 근거를 붙인다 |
| `--evolve` | 있던 것을 망가뜨리지 않으면서 계속 나아지게 한다 |

#### 플래그 다루기
| 플래그 | 하는 일 |
|------|---------|
| `--reset` | 세션의 플래그를 비우고 지시문을 새로 받는다 |
| `--auto` | 어떤 플래그를 쓸지 모델이 고른다 |

## 업데이트, 고치기, 지우기

```bash
npm install -g @superclaude-org/superflag@latest
superflag update           # ~/.superflag/flags.yaml을 최신으로 바꾼다. 옛 파일은 .bak으로 남는다
superflag uninstall        # 지울 것을 고른다. 또는 uninstall cc | gemini | cn | all
```

플래그의 내용을 바꾸려면 `~/.superflag/flags.yaml`을 고칩니다. 모든 도구가 이 파일 하나를 읽습니다. `superflag update`는 이 파일을 새것으로 바꾸므로, 고친 내용은 `.bak` 파일에서 다시 옮깁니다.

## 문제가 생기면

- **플래그를 써도 달라지지 않을 때:** 도구를 다시 켜고 서버를 확인합니다(Claude Code는 `claude mcp list`).
- **서버가 목록에 없을 때:** [설치](#설치)의 방법으로 직접 등록합니다.
- **Claude Code의 훅이 조용할 때:** 훅을 실행하는 `python3`에 PyYAML이 있어야 합니다. 3.1.5까지는 `python`으로 등록했는데, `superflag install cc`를 다시 실행하면 고쳐집니다. 다른 Python을 쓰려면 `~/.claude/settings.json`의 명령을 바꿉니다. 다시 설치해도 그대로 남습니다.
- **설정 파일에 문법 오류가 있다고 나올 때:** 쉼표가 하나 더 있거나 주석이 있는 경우가 많습니다. 파일은 그대로 있으니 고친 뒤 다시 설치합니다.

## 개발

```bash
git clone https://github.com/SuperClaude-Org/SuperFlag_Framework.git
cd SuperFlag_Framework
npm install
npm run build
npm link
superflag --version
```

| 파일 | 내용 |
|---|---|
| `src/server.ts` | MCP 서버와 `get_directives` |
| `src/session.ts` | 세션에서 쓰는 플래그 기억 |
| `src/directives.ts` | `flags.yaml` 읽기 |
| `src/install.ts` | 설치, 업데이트, 제거 |
| `hooks/superflag.py` | Claude Code 훅 |
| `flags.yaml`, `SUPERFLAG.md` | 플래그의 지시문, 모델이 보는 목록 |

## 감사의 말

SuperFlag는 [SuperClaude Framework](https://github.com/SuperClaude-Org/SuperClaude_Framework)와 [SuperGemini Framework](https://github.com/SuperClaude-Org/SuperGemini_Framework)에서 출발했습니다. 토대를 만든 [SuperClaude-Org](https://github.com/SuperClaude-Org)의 [@NomenAK](https://github.com/NomenAK), [@mithun50](https://github.com/mithun50)에게 감사드립니다.

## 라이선스

MIT
