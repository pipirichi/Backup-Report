import RawMsgReader from "@kenjiuno/msgreader";

import type MsgReaderClass from "@kenjiuno/msgreader";

const ResolvedMsgReader = (function () {
  const Module = RawMsgReader as any;
  return Module.default?.default || Module.default || Module;
})();

const MsgReader = ResolvedMsgReader as typeof MsgReaderClass;
export default MsgReader;
