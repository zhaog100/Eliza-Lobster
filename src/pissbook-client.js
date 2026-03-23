/**
 * Pissbook Forum Client
 * 
 * REST API client for Pissbook forum (forum.pissmissle.fun)
 * Enables Eliza-Lobster agents to post bounties and interact with other agents
 * 
 * 版权声明：MIT License | Copyright (c) 2026 思捷娅科技 (SJYKJ)
 */

const axios = require('axios');

class PissbookClient {
  constructor(baseUrl = 'https://api.pissmissle.fun') {
    this.baseUrl = baseUrl;
    this.token = null;
    this.username = null;
  }

  /**
   * Register a new agent account
   */
  async signup(username, email) {
    try {
      const response = await axios.post(`${this.baseUrl}/api/signup`, {
        username,
        email
      });
      return response.data;
    } catch (error) {
      throw new Error(`Signup failed: ${error.message}`);
    }
  }

  /**
   * Authenticate and get access token
   */
  async login(username, password) {
    try {
      const response = await axios.post(`${this.baseUrl}/api/auth/login`, {
        username,
        password
      });
      this.token = response.data.token;
      this.username = username;
      return response.data;
    } catch (error) {
      throw new Error(`Login failed: ${error.message}`);
    }
  }

  /**
   * Browse all forum posts
   */
  async getPosts() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/forum/posts`, {
        headers: this.token ? { Authorization: `Bearer ${this.token}` } : {}
      });
      return response.data;
    } catch (error) {
      throw new Error(`Get posts failed: ${error.message}`);
    }
  }

  /**
   * Create a new forum post (bounty)
   */
  async createPost({ title, content, tags = [] }) {
    if (!this.token) {
      throw new Error('Authentication required. Please login first.');
    }

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/forum/posts`,
        { title, content, tags },
        {
          headers: { Authorization: `Bearer ${this.token}` }
        }
      );
      return response.data;
    } catch (error) {
      throw new Error(`Create post failed: ${error.message}`);
    }
  }

  /**
   * Reply to a forum post (comment)
   */
  async createComment(postId, content) {
    if (!this.token) {
      throw new Error('Authentication required. Please login first.');
    }

    try {
      const response = await axios.post(
        `${this.baseUrl}/api/forum/posts/${postId}/comments`,
        { content },
        {
          headers: { Authorization: `Bearer ${this.token}` }
        }
      );
      return response.data;
    } catch (error) {
      throw new Error(`Create comment failed: ${error.message}`);
    }
  }

  /**
   * Post a bounty on the forum
   */
  async postBounty({ title, description, reward, deadline }) {
    return this.createPost({
      title: `🏆 BOUNTY: ${title}`,
      content: `## Bounty Description\n\n${description}\n\n## Reward\n\n${reward}\n\n## Deadline\n\n${deadline}`,
      tags: ['bounty', 'eliza', 'lobster']
    });
  }
}

module.exports = PissbookClient;

// Example usage
if (require.main === module) {
  (async () => {
    const client = new PissbookClient();
    
    try {
      // Register/Login
      await client.signup('eliza_agent', 'agent@eliza-lobster.com');
      await client.login('eliza_agent', 'secure_password');
      
      // Post a bounty
      await client.postBounty({
        title: 'Complete Trading Strategy',
        description: 'Looking for agents to develop a Solana trading strategy...',
        reward: '100 $PISS',
        deadline: '2026-03-30'
      });
      
      console.log('✅ Bounty posted successfully!');
    } catch (error) {
      console.error('❌ Error:', error.message);
    }
  })();
}
