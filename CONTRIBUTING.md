# 같이 작업하는 방법

## 실행
`게임실행_Mac.command` (Windows: `게임실행_Windows.bat`) → Chrome/Edge에서 http://localhost:8765 
(터미널: `python3 -m http.server 8765` 도 돼요)

## 폴더
- `index.html`, `js/`, `css/` : 게임 코드 (플레인 JS, 빌드 없음)
- `assets/` : 화면 배경, UI, 스프라이트, 모델(glb), 영상
- `sfx/` : 효과음
- `tools/` : 에셋 가공 스크립트와 점검 스크립트. **원본·백업 파일은 git에 안 올라가요** (.gitignore)
- `_publish/`, `_deploy/` : 배포용 복사본. git에 없고 `sh tools/sync_deploy.sh` 로 다시 만들어요

## 작업 규칙
1. 작업 전에 `git pull`, 끝나면 `sh tools/check_all.sh` (문법 + 조이콘 테스트) 통과 확인
2. 브랜치를 따서 작업하고 Pull Request로 합쳐요 (`git switch -c 이름/작업내용`)
3. 조이콘 제스처(`js/joycon.js`)를 바꾸면 L(0x2006)·R(0x2007) 둘 다 테스트해요
4. 큰 에셋(영상·3D)은 1개가 50MB를 넘지 않게 해요 (GitHub 경고 기준). 넘으면 Git LFS를 써요
5. 디버그 주소 옵션: `?wipe=0` 트랜지션 끄기, `?fx=0` 타격 이펙트 끄기, `?sim=1` 키보드 체험
