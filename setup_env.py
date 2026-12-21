import secrets
from pathlib import Path
path=Path('.env')
if path.exists():
    print('Đã có .env. Giữ nguyên cấu hình và mật khẩu.')
else:
    pwd=secrets.token_urlsafe(18)
    with path.open('x',encoding='utf8') as f:
        f.write(f'ADMIN_EMAIL=admin@smartparking.local\nADMIN_PASSWORD={pwd}\nMYSQLROOT={secrets.token_hex(24)}\nMYSQLPASSWORD={secrets.token_hex(24)}\n')
    path.chmod(0o600)
    print('Tài khoản quản lý lưu trong .env. Không chia sẻ tệp này.')
    print('admin@smartparking.local',pwd)
