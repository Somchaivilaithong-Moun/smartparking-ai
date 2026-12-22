"""Publish this directory to its own GitHub repository without force pushing."""
import os, re, shutil, subprocess, sys
from datetime import datetime
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)

def git(*args, read=False, optional=False):
    r=subprocess.run(['git',*args],check=not optional,stdout=subprocess.PIPE if read else None)
    return r.stdout.decode('utf-8').strip() if read else r.returncode

def require(condition, msg):
    if not condition:
        raise SystemExit(msg)

def publish():
    require(shutil.which('git'), 'Cần cài Git for Windows rồi mở lại cửa sổ.')
    remote_re=r'https://github[.]com/[A-Za-z0-9-]+/[A-Za-z0-9_.-]+[.]git'
    if not Path('.git').exists():
        require(not any((parent / '.git').exists() for parent in Path.cwd().parents),
                'Giải nén vào thư mục riêng ngoài kho Git khác.')
        git('init','-b','main')
    require(git('branch','--show-current',read=True)=='main','Hãy chuyển sang nhánh main trước khi gửi.')
    if 'origin' not in git('remote',read=True).splitlines():
        url=input('Dán URL HTTPS của kho GitHub trống, kết thúc bằng .git: ').strip()
        require(re.fullmatch(remote_re,url),'URL cần có dạng https://github.com/TaiKhoan/TenKho.git')
        git('remote','add','origin',url)
    remote=git('remote','get-url','--push','--all','origin',read=True)
    require(re.fullmatch(remote_re,remote),'Kiểm tra origin. Chỉ dùng một URL HTTPS GitHub, không chứa token.')
    local=git('config','--local','--get','smartparking.target',read=True,optional=True)
    if not local:
        print('Kho nhận mã nguồn:',remote)
        require(input('Xác nhận đúng kho riêng của SmartParking bằng cách nhập OK: ').strip()=='OK','Đã dừng.')
        git('config','--local','smartparking.target',remote)
    require(not local or local==remote,'Địa chỉ kho đã thay đổi. Hãy kiểm tra cấu hình Git.')
    for field,title in [('name','Tên tác giả'),('email','Email GitHub hoặc noreply')]:
        if not git('config','--get','user.'+field,read=True,optional=True):
            val=input(title+': ').strip()
            require(val,'Thiếu thông tin tác giả Git.')
            git('config','--local','user.'+field,val)
    for name in ('main.py','export_xlsx.py','publish.py','setup_env.py','test_openai.py','smoke.py'):
        compile(Path(name).read_bytes(),name,'exec')
    if shutil.which('node'):
        for f in Path('web').glob('*.js'):
            subprocess.run(['node','--check',str(f)],check=True)
    for entry in ('MERGE_HEAD','rebase-merge','rebase-apply','CHERRY_PICK_HEAD'):
        require(not Path('.git',entry).exists(),'Hoàn thành xử lý xung đột Git trước.')
    allowed=set('main.py export_xlsx.py publish.py setup_env.py smoke.py test_openai.py .gitignore .dockerignore .gitattributes Dockerfile compose.yaml render.yaml schema.sql requirements.txt CAP_NHAT_WEB.bat KHOI_DONG.bat README.md HUONG_DAN.txt DATABASE.md'.split())
    def safe(name):
        p=Path(name)
        return name in allowed or (name.startswith('web/') and p.suffix.lower() in
            {'.html','.css','.js','.wasm','.onnx','.txt','.svg','.png','.jpg','.webp','.ico'}
            and not any(part.startswith('.') for part in p.parts))
    candidates=git('ls-files','--cached','--others','--exclude-standard','-z',read=True).split('\0')
    ignored=[n for n in candidates if n and not safe(n)]
    if ignored:
        print('Ngoài danh sách gửi, hãy kiểm tra nếu cần bổ sung:',', '.join(ignored))
    paths=[n for n in candidates if n and safe(n)]
    require(paths,'Thiếu mã nguồn.')
    for name in paths:
        p=Path(name)
        require(not p.is_symlink(),'Không gửi liên kết tệp '+name)
        if p.exists() and p.suffix not in {'.onnx','.wasm','.png','.jpg','.webp','.ico'}:
            require(not re.search(rb'sk-[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----',p.read_bytes()),'Phát hiện khóa trong '+name)
    git('add','-A','--',*paths)
    staged=git('diff','--cached','--name-only','--no-renames','-z',read=True)
    require(not staged or all(safe(n) for n in staged.rstrip('\0').split('\0')),'Có tệp ngoài dự án đang được stage. Kiểm tra git status.')
    if staged:
        git('diff','--cached','--stat')
        git('commit','-m','SmartParking '+datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
    # Retry pending commits after a failed network push, even when no files changed.
    print('Đang gửi tới',remote,flush=True)
    git('push','-u','origin','main')
    print('GitHub đã đồng bộ. Mã commit:',git('rev-parse','--short','HEAD',read=True))
    print('Nếu đã liên kết Render, kiểm tra Events của dịch vụ và chờ Live.')

if __name__=='__main__':
    try:
        publish()
    except (OSError,subprocess.CalledProcessError,SyntaxError) as exc:
        print('Cập nhật chưa hoàn tất.',exc)
        print('Kiểm tra lỗi phía trên và git status. Nếu kho có thay đổi mới, đồng bộ trong VS Code trước.')
        sys.exit(1)
