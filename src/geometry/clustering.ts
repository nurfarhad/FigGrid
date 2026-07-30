export type ClusterInput = {
  value: number;
  weight: number;
  source: string;
};

export type Cluster = {
  value: number;
  weight: number;
  count: number;
  sources: string[];
};

export function clusterValues(inputs: ClusterInput[], threshold: number): Cluster[] {
  if (inputs.length === 0) return [];

  const sorted = [...inputs].sort((a, b) => a.value - b.value);
  const clusters: Cluster[] = [];

  for (const input of sorted) {
    const last = clusters[clusters.length - 1];
    if (!last || Math.abs(input.value - last.value) > threshold) {
      clusters.push({ value: input.value, weight: input.weight, count: 1, sources: [input.source] });
      continue;
    }

    const totalWeight = last.weight + input.weight;
    last.value = (last.value * last.weight + input.value * input.weight) / totalWeight;
    last.weight = totalWeight;
    last.count += 1;
    if (!last.sources.includes(input.source)) last.sources.push(input.source);
  }

  return clusters;
}
