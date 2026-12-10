export function createPhotoDiagnostics(config) {
  if (new URLSearchParams(location.search).get("debugPhotos") !== "1") return;

  const panel = document.createElement("details");
  panel.style.cssText = "position:fixed;top:8px;left:8px;z-index:2147483647;max-width:calc(100vw - 16px);max-height:55vh;overflow:auto;background:#fff;color:#261c28;padding:10px;border:1px solid #aa92a6;border-radius:8px;font:13px system-ui";
  const title = document.createElement("summary");
  title.textContent = "照片诊断";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "复制诊断报告";
  const output = document.createElement("textarea");
  output.readOnly = true;
  output.setAttribute("aria-label", "照片诊断 JSON 报告");
  output.style.cssText = "display:block;width:min(355px,calc(100vw - 40px));height:30vh;box-sizing:border-box;margin-top:6px";
  panel.append(title, copy, output);
  document.body.append(panel);

  const facets = config?.layer3?.facets;
  const clicks = [];
  const modules = ["../config.js", "./main.js", "./layer3Carousel.js", "./textures.js"]
    .map(path => new URL(path, import.meta.url).href);
  const frames = Array.from({ length: 6 }, (_, index) => {
    const facet = facets?.[index];
    const value = facet?.photoUrl;
    const frame = {
      index, name: facet?.name ?? null, exists: Boolean(facet),
      photoUrl: value ?? null, photoUrlType: typeof value, empty: !value,
      resolvedUrl: null, request: "未请求", texture: {},
    };
    if (value) {
      try { frame.resolvedUrl = new URL(value, document.baseURI).href; }
      catch (error) { frame.urlError = error.message; }
    }
    return frame;
  });

  function cause(frame) {
    if (!Array.isArray(facets)) return "配置对象不存在";
    if (!frame.exists) return "对应 facet 不存在";
    if (frame.empty) return "photoUrl 为空";
    if (frame.urlError) return "图片 URL 解析错误";
    if (frame.texture.error) return "Three.js 纹理绘制失败";
    if (frame.request === "error") return "图片请求或解码失败";
    if (frame.request === "load" && !frame.texture.updated) return "图片已加载，纹理未更新";
    if (frame.texture.updated && !frame.texture.planeAttached) return "图片已解码，但 3D 面片未挂载";
    if (frame.texture.updated && frame.texture.uploadedVersion !== frame.texture.version) return "纹理已更新，尚未观察到新版纹理上传";
    if (frame.texture.updated) return "纹理已更新，最终画面需目视核对";
    return "等待纹理加载";
  }

  function render() {
    const entries = performance.getEntriesByType("resource");
    const report = {
      page: location.href,
      configExists: Boolean(config),
      facetsArrayExists: Array.isArray(facets),
      resources: entries.filter(entry =>
        modules.includes(entry.name) || frames.some(frame => frame.resolvedUrl === entry.name)
      ).map(entry => ({
        url: entry.name, status: entry.responseStatus || null, transferSize: entry.transferSize,
      })),
      frames: frames.map(frame => ({ ...frame, diagnosis: cause(frame) })),
      clicks,
    };
    output.value = JSON.stringify(report, null, 2);
  }

  copy.addEventListener("click", async () => {
    render();
    try {
      await navigator.clipboard.writeText(output.value);
      copy.textContent = "已复制";
    } catch {
      output.focus();
      output.select();
      copy.textContent = "已选中，请手动复制";
    }
  });
  panel.addEventListener("toggle", render);
  render();

  return {
    click(object) {
      const { facetIndex: index } = object.userData;
      const facet = Number.isInteger(index) && index >= 0 && index < facets?.length
        ? facets[index] : undefined;
      const record = {
        objectName: object.name, objectType: object.type, objectId: object.id,
        userData: { ...object.userData }, facetIndex: index ?? null,
        facet: facet ? { ...facet } : null, photoUrl: facet?.photoUrl ?? null,
        branch: null, image: null,
      };
      record.diagnosis = !Array.isArray(facets) ? "配置对象不存在"
        : !Number.isInteger(index) || index < 0 || index >= facets.length ? "facetIndex 无效"
        : !facet ? "对应 facet 不存在"
        : !facet.photoUrl ? "photoUrl 为空" : frames[index]?.urlError || null;
      clicks.push(record);
      render();
      return record;
    },
    preview(record, branch, img) {
      record.branch = branch;
      if (!img) { render(); return; }
      const update = event => {
        record.image = {
          created: true, src: img.src, currentSrc: img.currentSrc,
          complete: img.complete, naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight, event,
          error: event === "error" ? "浏览器 img error 事件未提供底层错误详情" : null,
        };
        if (event === "error") record.diagnosis = "预览图片请求或解码失败";
        if (event === "load") record.diagnosis = null;
        render();
      };
      img.addEventListener("load", () => update("load"), { once: true });
      img.addEventListener("error", () => update("error"), { once: true });
      queueMicrotask(() => { if (!record.image) update("等待"); });
    },
    texture(index, details) {
      const frame = frames[index];
      if (!frame) return;
      Object.assign(frame.texture, details);
      if (details.request) frame.request = details.request;
      render();
    },
  };
}
