import type { PresetCase } from '../core/types.ts';

export const PRESET_CASES: PresetCase[] = [
  {
    id: 'thesis-materials-risky',
    name: '本科材料毕业论文草稿（含 2 假引文 + 1 撤稿雷 + 1 错配）',
    shortLabel: '材料毕设雷区草稿',
    badge: '含撤稿+假引文',
    badgeTone: 'danger',
    description:
      '模拟高校本科/硕士材料与高分子毕业论文初稿（混排 GB/T 7714 国标与 IEEE 格式），隐藏 1 篇 Nature 重大撤稿论文、2 篇大模型凭空捏造的假引文、1 篇年份与作者写错的错配条目，以及 5 篇真实奠基文献。',
    recommendedFormat: 'GB/T 7714 + IEEE 混排',
    content: `# 毕业论文参考文献初稿（高分子复合材料与二维纳米材料方向）

[1] FLORY P J. Thermodynamics of High Polymer Solutions[J]. The Journal of Chemical Physics, 1942, 10(1): 51-61. DOI: 10.1063/1.1723621.
[2] DE GENNES P G. Reptation of a Polymer Chain in the Presence of Fixed Obstacles[J]. The Journal of Chemical Physics, 1971, 55(2): 572-579. DOI: 10.1063/1.1675789.
[3] K. S. Novoselov, A. K. Geim, S. V. Morozov, et al., "Electric Field Effect in Atomically Thin Carbon Films," Science, vol. 306, no. 5696, pp. 666-669, 2004. doi: 10.1126/science.1102896.
[4] A. K. Geim and K. S. Novoselov, "The rise of graphene," Nature Materials, vol. 6, no. 3, pp. 183-191, 2007. doi: 10.1038/nmat1849.
[5] M. Naguib, M. Kurtoglu, V. Presser, et al., "Two-Dimensional Nanocrystals Produced by Exfoliation of Ti3AlC2," Advanced Materials, vol. 23, no. 37, pp. 4248-4253, 2011. doi: 10.1002/adma.201102306.
[6] DASENBROCK-GAMMON N, SNIDER E, MCBRIDE R, et al. Evidence of near-ambient superconductivity in a N-doped lutetium hydride[J]. Nature, 2023, 615: 244-250. DOI: 10.1038/s41586-023-05742-0.
[7] L. Chen, Y. Zhao, and M. K. Anderson, "Generalized Gradient Approximation Made Simple," Physical Review Letters, vol. 77, no. 18, pp. 3865-3868, 2004. doi: 10.1103/PhysRevLett.77.3865.
[8] ZHANG W, LIU H, WANG Q. Quantum-Informed Hyper-Entangled Self-Evolving MXene Polymer Nanocomposites for Room-Temperature Super-Toughness[J]. Macromolecules, 2024, 57(14): 6812-6825. DOI: 10.1021/acs.macromol.2024.99412.
[9] H. Tanaka, R. S. Miller, and J. Xu, "Autonomous Foundation Neural Scaling Laws for Ultra-High-Entropy Graphene-Polymer Interfaces," Nature Materials, vol. 24, pp. 1024-1035, 2025. doi: 10.1038/s41563-025-88412-x.
`,
  },
  {
    id: 'bearing-review-bib',
    name: '轴承故障诊断综述 BibTeX（含 DOI 错配 + AI 假引文）',
    shortLabel: '轴承综述 BibTeX',
    badge: '含错配+假引文',
    badgeTone: 'warning',
    description:
      '机械工程/旋转机械故障诊断方向标准 .bib 综述库，覆盖谱峭度、Fast Kurtogram、MSSP 经典教程、WDCNN 与深度迁移学习，混入 1 条作者/年份写错的 CWRU 基准错配与 1 条 AI 编造的假 MSSP 文献。',
    recommendedFormat: 'BibTeX (.bib)',
    content: `@article{antoni2006sk,
  author = {J. Antoni},
  title = {The spectral kurtosis: a useful tool for characterising non-stationary signals},
  journal = {Mechanical Systems and Signal Processing},
  year = {2006},
  volume = {20},
  number = {2},
  pages = {282-307},
  doi = {10.1016/j.ymssp.2004.09.001}
}

@article{antoni2007kurtogram,
  author = {J. Antoni},
  title = {Fast computation of the kurtogram for the detection of transient faults},
  journal = {Mechanical Systems and Signal Processing},
  year = {2007},
  volume = {21},
  number = {1},
  pages = {108-124},
  doi = {10.1016/j.ymssp.2005.12.002}
}

@article{randall2011tutorial,
  author = {R. B. Randall and J. Antoni},
  title = {Rolling element bearing diagnostics---A tutorial},
  journal = {Mechanical Systems and Signal Processing},
  year = {2011},
  volume = {25},
  number = {2},
  pages = {485-520},
  doi = {10.1016/j.ymssp.2010.07.017}
}

@article{cwru_mismatch_2019,
  author = {H. Wang and M. Chen},
  title = {Rolling element bearing diagnostics using the Case Western Reserve University data: A benchmark study},
  journal = {Mechanical Systems and Signal Processing},
  year = {2019},
  volume = {64-65},
  pages = {100-131},
  doi = {10.1016/j.ymssp.2015.04.021}
}

@article{zhang2017wdcnn,
  author = {W. Zhang and G. Peng and C. Li and Y. Chen and Z. Zhang},
  title = {A New Deep Learning Model for Fault Diagnosis with Good Anti-Noise and Domain Adaptation Ability on Raw Vibration Signals},
  journal = {Sensors},
  year = {2017},
  volume = {17},
  number = {2},
  pages = {425},
  doi = {10.3390/s17020425}
}

@article{lei2020roadmap,
  author = {Y. Lei and B. Yang and X. Jiang and F. Jia and N. Li and A. K. Nandi},
  title = {Applications of machine learning to machine fault diagnosis: A review and roadmap},
  journal = {Mechanical Systems and Signal Processing},
  year = {2020},
  volume = {138},
  pages = {106587},
  doi = {10.1016/j.ymssp.2019.106587}
}

@article{ai_fake_bearing_2025,
  author = {K. V. Petrov and X. Lin and D. Morales},
  title = {Quantum-Informed Zero-Shot Neuromorphic Envelope Transformers for Bearing Prognostics},
  journal = {Mechanical Systems and Signal Processing},
  year = {2025},
  volume = {224},
  pages = {119999},
  doi = {10.1016/j.ymssp.2025.119999}
}
`,
  },
  {
    id: 'clean-compliant',
    name: '高分子与 AI 多智能体交叉前沿 · 全绿合规列表（0 雷区）',
    shortLabel: '全绿合规参考列表',
    badge: '100% 全绿通过',
    badgeTone: 'safe',
    description:
      '高质量全合规 APA / Markdown 参考文献清单，横跨高分子物理奠基理论与当代 AI 多智能体协作前沿，全部 DOI、作者、年份精准匹配且零撤稿。',
    recommendedFormat: 'APA / Markdown',
    content: `## References (Verified Compliant List)

- Flory, P. J. (1942). Thermodynamics of High Polymer Solutions. The Journal of Chemical Physics, 10(1), 51-61. https://doi.org/10.1063/1.1723621
- Doi, M., & Edwards, S. F. (1978). Dynamics of concentrated polymer systems. Part 1.—Brownian motion in the equilibrium state. Journal of the Chemical Society, Faraday Transactions 2, 74, 1789-1801. https://doi.org/10.1039/f29787401789
- Leibler, L. (1980). Theory of Microphase Separation in Block Copolymers. Macromolecules, 13(6), 1602-1617. https://doi.org/10.1021/ma60078a047
- Vaswani, A., Shazeer, N., Parmar, N., Uszkoreit, J., Jones, L., Gomez, A. N., Kaiser, L., & Polosukhin, I. (2017). Attention Is All You Need. Advances in Neural Information Processing Systems, 30, 5998-6008. https://doi.org/10.48550/arXiv.1706.03762
- Yao, S., Zhao, J., Yu, D., Du, N., Shafran, I., Narasimhan, K., & Cao, Y. (2023). ReAct: Synergizing Reasoning and Acting in Language Models. International Conference on Learning Representations (ICLR). https://doi.org/10.48550/arXiv.2210.03629
- Park, J. S., O'Brien, J. C., Cai, C. J., Morris, M. R., Liang, P., & Bernstein, M. S. (2023). Generative Agents: Interactive Simulacra of Human Behavior. Proceedings of the 36th Annual ACM Symposium on User Interface Software and Technology (UIST), 1-22. https://doi.org/10.1145/3586183.3606763
- Wu, Q., Bansal, G., Zhang, J., Wu, Y., Li, B., & Wang, C. (2023). AutoGen: Enabling Next-Gen LLM Applications via Multi-Agent Conversation. arXiv preprint arXiv:2308.08155. https://doi.org/10.48550/arXiv.2308.08155
- Hong, S., Zhuge, M., Chen, J., Zheng, X., Cheng, Y., & Wu, C. (2024). MetaGPT: Meta Programming for A Multi-Agent Collaborative Framework. International Conference on Learning Representations (ICLR). https://doi.org/10.48550/arXiv.2308.00352
`,
  },
];
