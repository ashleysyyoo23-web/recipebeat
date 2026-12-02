// Safari 26.x: 후처리용 HalfFloat 그림판에 한도(65504)를 넘는 밝기를 쓰면 '무한대'로 저장되고,
// 톤 매핑에서 검게 바뀐다(광택 물체의 아주 작은 하이라이트가 까맣게 뚫림). 장면을 그릴 때 밝기 상한을 둔다.
import { ShaderChunk } from 'three';
if (!ShaderChunk.opaque_fragment.includes('HDR_CLAMP'))
  ShaderChunk.opaque_fragment = '// HDR_CLAMP\noutgoingLight = isnan(outgoingLight.r + outgoingLight.g + outgoingLight.b) ? vec3(0.) : min(outgoingLight, vec3(64.));\n' + ShaderChunk.opaque_fragment;
