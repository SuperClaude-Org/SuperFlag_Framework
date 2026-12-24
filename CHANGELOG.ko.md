# 변경 기록

[English](CHANGELOG.md) (3.1.5까지의 기록은 영어판에 있습니다)

## [3.1.6] - 2026-12-24

**SuperFlag를 설치할 때, 문법 오류가 있는 설정 파일을 새 파일로 바꾸지 않습니다.**

### 무엇이 문제였나

설정 파일에 쉼표가 하나 더 있거나 주석이 있어서 읽지 못하면, `superflag install`이 그 파일을 새로 만들고 성공했다고 알렸습니다. 안에 있던 다른 설정은 백업 없이 사라졌습니다. 3.1.5까지의 버전에서 `~/.claude/settings.json`, `~/.claude.json`, `~/.gemini/settings.json`, `~/.continue/config.yaml`이 해당합니다.

우분투나 WSL처럼 `python3`만 있고 `python`이 없는 환경에서는 Claude Code의 훅이 실행되지 않았습니다.

### 어떻게 고쳤나

- 문법 오류가 있는 설정 파일은 그대로 둡니다. 어느 파일을 고쳐야 하는지 알려 줍니다.
- macOS와 리눅스에서는 훅을 `python3`으로 등록합니다(#1, dheerajc8073 님이 #2로 기여). 다시 설치하면 옛 명령을 바꾸고, 훅에 쓸 Python을 직접 정해 두었으면 그대로 둡니다.

### 바뀐 것

- Node.js 18 이상이 필요합니다. 함께 쓰는 라이브러리가 이미 요구하던 버전입니다.

### 업데이트하는 방법

`npm install -g @superclaude-org/superflag@latest`, `superflag install cc`를 차례로 실행하고 Claude Code를 다시 켭니다. 예전 설치로 비워진 설정 파일은 따로 해 둔 백업에서 되돌립니다. SuperFlag가 남긴 백업은 없습니다.
