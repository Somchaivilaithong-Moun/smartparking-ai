"""Run using the same isolated database environment as smoke.py. No external AI requests."""
import os, secrets, unittest
from unittest.mock import patch
import httpx
from fastapi.testclient import TestClient
import main

class AssistantTest(unittest.TestCase):
    def test_chat(self):
        with patch.dict(os.environ,OPENAI_API_KEY='unit-test',OPENAI_MODEL='gpt-6-luna',OPENAI_DAILY_LIMIT='7',OPENAI_CUSTOMER_LIMIT='5',OPENAI_MIN_INTERVAL='0'):
            main._last_ask.clear()
            with TestClient(main.app,base_url='https://testserver',headers={'X-Parking':'1'}) as client:
                def ask():
                    return client.post('/api/chat',json={'q':'Còn bao nhiêu ô?'})
                with patch.object(main.httpx,'post') as post:
                    self.assertEqual(ask().status_code,401)
                    client.post('/api/auth/register',json={'email':secrets.token_hex(4)+'@parking.test','password':secrets.token_hex(12)}).raise_for_status()
                    self.assertEqual(client.post('/api/chat',json={'q':'sk-'+'x'*16}).status_code,400)
                    post.assert_not_called()
                    req=httpx.Request('POST','https://api.openai.com/v1/responses')
                    post.return_value=httpx.Response(200,request=req,json={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'Chào bạn'}]}]})
                    for _ in range(5):
                        self.assertEqual(ask().json()['answer'],'Chào bạn')
                    self.assertIn('khách hàng',post.call_args.kwargs['json']['instructions'])
                    self.assertEqual(ask().status_code,429)
                    self.assertEqual(post.call_count,5)
                    post.reset_mock()
                    client.post('/api/auth/login',json={'email':os.environ['ADMIN_EMAIL'],'password':os.environ['ADMIN_PASSWORD']}).raise_for_status()
                    req=httpx.Request('POST','https://api.openai.com/v1/responses')
                    post.return_value=httpx.Response(200,request=req,json={'status':'completed','output':[{'type':'reasoning'},{'type':'message','content':[{'type':'output_text','text':'Đã nhận dữ liệu.'}]}]})
                    self.assertEqual(ask().json()['answer'],'Đã nhận dữ liệu.')
                    payload=post.call_args.kwargs['json']
                    self.assertFalse(payload['store'])
                    self.assertNotIn('51A1234',str(payload))
                    self.assertNotIn('unit-test',str(payload))
                    post.return_value=httpx.Response(429,request=req)
                    self.assertIn('hạn mức',ask().json()['notice'])
                    self.assertIn('giới hạn',ask().json()['notice'])
                    self.assertEqual(post.call_count,2)
    def test_unlimited(self):
        with patch.dict(os.environ,OPENAI_API_KEY='unit-test',OPENAI_DAILY_LIMIT='',OPENAI_CUSTOMER_LIMIT='',OPENAI_MIN_INTERVAL='0'):
            main._last_ask.clear()
            with TestClient(main.app,base_url='https://testserver',headers={'X-Parking':'1'}) as client:
                client.post('/api/auth/register',json={'email':secrets.token_hex(4)+'@parking.test','password':secrets.token_hex(12)}).raise_for_status()
                with patch.object(main.httpx,'post') as post:
                    req=httpx.Request('POST','https://api.openai.com/v1/responses')
                    post.return_value=httpx.Response(200,request=req,json={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'OK'}]}]})
                    for _ in range(12):
                        self.assertEqual(client.post('/api/chat',json={'q':'Xin chào'}).json()['answer'],'OK')
            os.environ['OPENAI_MIN_INTERVAL']='2'
            main._last_ask.clear()
            with TestClient(main.app,base_url='https://testserver',headers={'X-Parking':'1'}) as client:
                client.post('/api/auth/register',json={'email':secrets.token_hex(4)+'@parking.test','password':secrets.token_hex(12)}).raise_for_status()
                with patch.object(main.httpx,'post') as post:
                    req=httpx.Request('POST','https://api.openai.com/v1/responses')
                    post.return_value=httpx.Response(200,request=req,json={'status':'completed','output':[{'type':'message','content':[{'type':'output_text','text':'OK'}]}]})
                    self.assertEqual(client.post('/api/chat',json={'q':'a'}).status_code,200)
                    self.assertEqual(client.post('/api/chat',json={'q':'b'}).status_code,429)
if __name__=='__main__':
    unittest.main()
