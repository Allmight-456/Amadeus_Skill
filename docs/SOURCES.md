# Sources and Design Inputs

These references informed the HLD. They are not runtime dependencies.

## Standards and product documentation

- [Agent Skills specification](https://agentskills.io/specification)
- [OpenAI: Build skills](https://learn.chatgpt.com/docs/build-skills)
- [OpenAI: Plugins](https://learn.chatgpt.com/docs/plugins)
- [Anthropic: Extend Claude with skills](https://code.claude.com/docs/en/skills)
- [Strands Agents hooks](https://strandsagents.com/docs/user-guide/concepts/agents/hooks/)

## Research and evaluation

- [CoALA: Cognitive Architectures for Language Agents](https://arxiv.org/abs/2309.02427)
- [MemP: Exploring Agent Procedural Memory](https://arxiv.org/abs/2508.06433)
- [Skill-Pro / ProcMEM](https://arxiv.org/abs/2602.01869)
- [MACLA: Learning Hierarchical Procedural Memory](https://arxiv.org/abs/2512.18950)
- [LEGOMem](https://arxiv.org/abs/2510.04851)
- [AFTER: Managing Procedural Memory in LLM Agents](https://arxiv.org/abs/2606.23127)
- [SkillsBench](https://arxiv.org/abs/2602.12670)
- [SkillsBench v1.1 release](https://www.skillsbench.ai/blogs/skillsbench-1-1)
- [SWE-Skills-Bench](https://arxiv.org/abs/2603.15401)
- [SkillLearnBench](https://arxiv.org/abs/2604.20087)
- [Procedural Memory Retrieval Benchmark](https://arxiv.org/abs/2511.21730)

## User-supplied design standards incorporated

- Set the right freedom level: outcomes and constraints over rigid steps.
- Use scripts when exact execution is required.
- Layer information through frontmatter, the main skill body, and on-demand references or scripts.
- Separate autonomous and explicit invocation.
- Curated compact skills need evaluation; unchecked self-generated and bloated skills can regress performance.
- Remove no-ops and duplicate instructions.
- Start evals small, include negative tests, isolate runs, repeat trials, compare harnesses, graduate capability evals, and test retirement.
