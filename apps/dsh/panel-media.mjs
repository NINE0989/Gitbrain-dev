// The host model route is text-only. Do not load Web transcription, request
// microphone access or stage attachments that cannot reach the host model.
export const defaultInstruction = ''
export function useMedia() {
  return {files:[],buttons:null,shelf:null,busy:false,paste:undefined,setFiles(){},cancel(){}}
}
