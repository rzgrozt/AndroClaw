# AndroClaw 0.2

[English](README.md) · [中文](README.zh.md) · [日本語](README.ja.md)

Android 안에서 OpenClaw를 실행하는 개인 AI 작업 공간입니다. 일반적인 앱 설치·설정에는 별도의 Termux 앱이나 터미널 명령이 필요하지 않습니다.

**현재 버전은 0.2 테스트 프리뷰(버전 코드 200)입니다.** [서명된 APK 다운로드](https://github.com/rzgrozt/AndroClaw/releases/download/v0.2/AndroClaw-0.2.apk) · [릴리스 정보](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2)

## 주요 화면

- **Assistant**: 스트리밍 대화, 검색 가능한 기록·모델, 파일·사진, 도구 승인, 중지 및 승인 모드를 유지하는 재생성.
- **Activity**: 실제 승인 요청, 일정·시간대 편집 및 저장된 실행 결과.
- **Mind**: 메모리·정체성 파일, 전문 어시스턴트 설정, 실제 체크인 및 메모리 통합 설정·기록.
- **Workspace**: 범위가 제한된 파일 탐색, 스킬, 채널 연결 및 실제 브라우저 가용 상태.

Settings는 전역에서 열 수 있습니다. 밝은/어두운 테마, 모션·투명도 축소 및 넓은 화면 탐색을 지원합니다. 저장 가능한 범위 내의 미전송 텍스트·모델 선택은 프로세스 재생성 후 복원되지만 첨부 파일은 다시 선택해야 합니다.

## 설치와 한계

Android 7.0 이상, ARM64 또는 x86_64, 초기 다운로드용 네트워크와 최소 2GB의 여유 공간이 필요합니다. APK는 약 9.9MB이며 전체 런타임은 처음 설정할 때 다운로드합니다. 기존 공식 앱 위에 설치하면 같은 서명 ID를 사용합니다. 삭제 후 재설치하면 개인 데이터가 지워집니다.

0.2는 테스트 프리뷰입니다. 사용자의 요청으로 남은 클라우드 Android 검증은 중단되었고 APK는 로컬에서 빌드·서명되었습니다. 브라우저 실행 파일, 전체 알림·가로 화면·인증정보 제거 검증, 실제 기기·개인 OAuth·음성/시각 모델 및 백업 복원 검증에는 제한이 남아 있습니다. 모델 추론은 설정한 공급자에서 수행됩니다.

- [현재 문서](docs/androclaw/README.md) · [기기 테스트](docs/androclaw/DEVICE-TESTING.md)
- [검증 결과](docs/androclaw/TEST-REPORT.md) · [기능 및 제한](docs/androclaw/UI-CAPABILITIES.md)
- [개발자 안내](android/README.md) · [기여하기](CONTRIBUTING.md)

상속된 별도 CLI/Termux 작업 흐름은 [이전 한국어 안내](README.upstream.ko.md)에 보존되어 있습니다. 해당 안내를 0.2 APK 설치 절차와 혼동하지 마세요.
