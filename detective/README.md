# 디알레고 수학 탐정 사무소 · 30판

디알레고매쓰랩 학생용 픽셀 추리 게임입니다. 사건 30개(CASE 01–30, 6개 챕터)를 풀면서
수열·소수·도형·비율·시계 같은 중등 수학 개념을 익힙니다.

- 주소: https://mathpapa81.github.io/dialego-wrong-answer/detective/
- 폰 브라우저에서 열고 **[📲 홈 화면에 추가]** 를 누르면 앱처럼(전체 화면) 열립니다.
  - Android Chrome: 버튼 → 설치 창
  - iPhone Safari: 공유(⬆︎) → 홈 화면에 추가
- 진행 상황(해결한 사건·최단 기록)은 그 기기의 브라우저 저장소(localStorage)에만 남습니다.
  서버로 아무것도 보내지 않습니다.
- 소리: 오른쪽 위 ♪ 버튼으로 끄고 켤 수 있습니다.

## 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 게임 전체(그림·문제·해설이 한 파일에 들어 있음). 외부 자원 0개 |
| `manifest.webmanifest` | 홈 화면 앱 정보(이름·아이콘·전체 화면) |
| `sw.js` | 서비스워커 — 화면은 네트워크 우선, 끊기면 저장본으로 연다 |
| `icon-*.png`, `apple-touch-icon.png` | 공식 로고로 만든 홈 화면 아이콘 |

## 원본과 빌드

- 원본: 수파맨 미니앱 `work/math_detective_ep1/app/index.html`
- 빌드: `python3 work/detective_webapp/build_site.py`
  (PWA 태그·설치 버튼·아이콘을 넣고, 공개 금지 값 0건을 검사한 뒤 `work/detective_webapp/repo/`에 출력)
- 이 폴더는 빌드 결과를 그대로 복사한 것입니다. 직접 고치지 말고 원본·빌드 스크립트를 고친 뒤 다시 복사하세요.
