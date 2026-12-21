#include <jni.h>
#include "llama.h"
#include <algorithm>
#include <atomic>
#include <mutex>
#include <string>
#include <vector>

static std::atomic<bool> cancelled{false};
static std::once_flag initialized;

static std::string bytes(JNIEnv *env, jbyteArray input) {
    std::string text(env->GetArrayLength(input), '\0');
    env->GetByteArrayRegion(input, 0, text.size(), reinterpret_cast<jbyte *>(text.data()));
    return text;
}
static jbyteArray result(JNIEnv *env, const std::string &text) {
    auto output=env->NewByteArray(text.size());
    env->SetByteArrayRegion(output,0,text.size(),reinterpret_cast<const jbyte *>(text.data()));
    return output;
}

extern "C" JNIEXPORT void JNICALL Java_cn_shike_diary_LocalChat_cancel(JNIEnv *,jclass) { cancelled.store(true); }

extern "C" JNIEXPORT jbyteArray JNICALL Java_cn_shike_diary_LocalChat_generate(JNIEnv *env,jclass,jbyteArray file,jbyteArray prompt) {
    std::call_once(initialized,[](){llama_backend_init();});
    cancelled.store(false);
    auto mp=llama_model_default_params();
    mp.n_gpu_layers=0;mp.use_mmap=true;
    auto model=llama_model_load_from_file(bytes(env,file).c_str(),mp);
    if(!model)return result(env,"离线模型加载失败，请重新导入模型文件。");
    auto cp=llama_context_default_params();cp.n_ctx=1024;cp.n_batch=256;cp.n_threads=3;cp.n_threads_batch=3;
    auto ctx=llama_init_from_model(model,cp);
    if(!ctx){llama_model_free(model);return result(env,"本机可用内存不足，暂时无法运行模型。");}
    auto vocab=llama_model_get_vocab(model);auto text=bytes(env,prompt);
    std::vector<llama_token> tokens(text.size()+8);
    int count=llama_tokenize(vocab,text.data(),text.size(),tokens.data(),tokens.size(),false,true);
    std::string reply;
    if(count<1||count>800){reply="这条问题较长，请缩短后再试。";}
    else{
        bool ok=true;
        for(int i=0;i<count&&!cancelled.load();i+=256){if(llama_decode(ctx,llama_batch_get_one(tokens.data()+i,std::min(256,count-i)))!=0){ok=false;break;}}
        auto sampler=llama_sampler_init_greedy();
        for(int i=0;ok&&i<160&&!cancelled.load();i++){
            auto token=llama_sampler_sample(sampler,ctx,-1);
            if(llama_vocab_is_eog(vocab,token))break;
            char piece[256];int n=llama_token_to_piece(vocab,token,piece,sizeof(piece),0,false);
            if(n>0)reply.append(piece,n);
            if(llama_decode(ctx,llama_batch_get_one(&token,1))!=0)break;
        }
        llama_sampler_free(sampler);
        if(cancelled.load())reply+="（已停止）";
        if(reply.empty())reply="这次没有生成回答，请换个短问题重试。";
    }
    llama_free(ctx);llama_model_free(model);return result(env,reply);
}
