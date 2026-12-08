# Oberoende kontroll i Python: dekryptera som en telefon gör (RFC 8291/8188) och verifiera VAPID-signaturen.
import json,base64,hmac,hashlib,jwt
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
u=lambda s:base64.urlsafe_b64decode(s+'='*(-len(s)%4))
ua=json.load(open('/tmp/ua.json'));out=json.load(open('/tmp/out.json'))
H=lambda k,d:hmac.new(k,d,hashlib.sha256).digest()
priv=ec.derive_private_key(ua['priv'],ec.SECP256R1());uapub=u(ua['pub']);auth=u(ua['auth'])
b=u(out['body']);salt=b[:16];rs=int.from_bytes(b[16:20],'big');idl=b[20];aspub=b[21:21+idl];ct=b[21+idl:]
secret=priv.exchange(ec.ECDH(),ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(),aspub))
ikm=H(H(auth,secret),b'WebPush: info\x00'+uapub+aspub+b'\x01')
prk=H(salt,ikm);cek=H(prk,b'Content-Encoding: aes128gcm\x00\x01')[:16];nonce=H(prk,b'Content-Encoding: nonce\x00\x01')[:12]
pt=AESGCM(cek).decrypt(nonce,ct,None);assert pt[-1]==2;msg=json.loads(pt[:-1])
print('OK  Telefonen kan dekryptera:',msg,'rs=',rs)
tok=out['auth'].split('t=')[1].split(',')[0];k=out['auth'].split('k=')[1]
pk=ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(),u(k));assert k==out['pub']
c=jwt.decode(tok,pk,algorithms=['ES256'],audience='https://web.push.apple.com')
print('OK  VAPID-signaturen är giltig:',c)
