if (
  !["true", "1"].includes(process.env.NETLIFY_NEXT_SKEW_PROTECTION) ||
  !process.env.NEXT_DEPLOYMENT_ID ||
  process.env.NEXT_DEPLOYMENT_ID === "0"
) {
  throw new Error(
    "Netlify must assign a deployment identifier before building. Use a hosted build or `netlify deploy --build`; separately built uploads cannot guarantee deployment routing.",
  );
}
